import { Injectable } from "@nestjs/common";
import { guestTableStateSchema, type GuestClosed, type GuestTableState } from "@repo/shared/ordering";
import { EventsService } from "../../../shared/events/events.service";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { TablesService } from "../../floor/tables.service";
import { hashGuestToken, newGuestToken } from "../domain/guest-token";
import { MAX_FAILED_JOIN_ATTEMPTS, tryJoin, type JoinResult } from "../domain/join-code";
import { CheckRepository } from "../infrastructure/check-repository";
import { orderFields, toOrderView } from "../infrastructure/order-view";
import { refuse } from "./refusal";

// Long enough to read it at the door; a phone opened the next day starts afresh
const CLOSED_SHOWN_MS = 2 * 60 * 60 * 1000;

// The table a request is about, and the phone it comes from
export type GuestAddress = { slug: string; code: string; token: string | undefined };

// A phone's place at a table: its session, what it may see, and joining with the code
@Injectable()
export class GuestTableService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly tables: TablesService,
    private readonly checks: CheckRepository,
  ) {}

  // Finds the session behind the cookie. A cookie from another table doesn't count here.
  async locate({ slug, code, token }: GuestAddress) {
    const { restaurantId, table } = await this.tables.locate(slug, code);
    const session = token
      ? await this.prisma.forTenant(restaurantId).guestSession.findFirst({
          where: { restaurantId, tableId: table.id, tokenHash: hashGuestToken(token) },
          select: { id: true },
        })
      : null;
    return { restaurantId, tableId: table.id, sessionId: session?.id ?? null };
  }

  async requireSession(address: GuestAddress) {
    const { sessionId, ...place } = await this.locate(address);
    if (!sessionId) throw refuse({ reason: "SESSION_REQUIRED", message: "Sayfayı yenileyip tekrar deneyin." });
    return { ...place, sessionId };
  }

  // Asked for before the first order, so that the order and its retries carry the same identity.
  // Returns a token only when the phone needs a new one.
  async startSession(address: GuestAddress): Promise<string | null> {
    const { restaurantId, tableId, sessionId } = await this.locate(address);
    if (sessionId) return null;
    const token = newGuestToken();
    await this.prisma
      .forTenant(restaurantId)
      .guestSession.create({ data: { restaurantId, tableId, tokenHash: hashGuestToken(token) } });
    return token;
  }

  // Works without a session too: just looking at the menu stores nothing
  async getState(address: GuestAddress): Promise<GuestTableState> {
    const { restaurantId, tableId, sessionId } = await this.locate(address);
    const db = this.prisma.forTenant(restaurantId);
    const check = await db.check.findFirst({
      where: { restaurantId, tableId, status: "OPEN" },
      select: { id: true, joinCode: true, failedJoinAttempts: true },
    });
    const isAdmitted =
      check !== null &&
      sessionId !== null &&
      (await db.guestSession.count({ where: { id: sessionId, restaurantId, checkId: check.id } })) > 0;
    const orders = sessionId
      ? await db.order.findMany({
          // This sitting only: once the check closes, its orders leave the phone
          where: {
            restaurantId,
            guestSessionId: sessionId,
            OR: [{ status: { in: ["PENDING", "REJECTED"] } }, { check: { status: "OPEN" } }],
          },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: orderFields,
        })
      : [];
    const hasWorkingCode = check !== null && check.failedJoinAttempts < MAX_FAILED_JOIN_ATTEMPTS;
    // The table's, so every phone there sees it; only for phones that have a session
    const call = sessionId
      ? await db.waiterCall.findFirst({ where: { restaurantId, tableId, resolvedAt: null }, select: { reason: true, createdAt: true } })
      : null;
    // parse() keeps only the public fields
    return guestTableStateSchema.parse({
      isAdmitted,
      // No point in sharing a code that has stopped working
      joinCode: isAdmitted && hasWorkingCode ? check.joinCode : null,
      canJoin: !isAdmitted && hasWorkingCode,
      orders: orders.map(toOrderView),
      call: call && { reason: call.reason, createdAt: call.createdAt.toISOString() },
      // Only once nothing of a new sitting is on the phone
      closed: sessionId && orders.length === 0 ? await this.lastClosed(restaurantId, sessionId) : null,
    });
  }

  // The check this phone was admitted to, if it closed lately, with the dishes this phone ordered
  private async lastClosed(restaurantId: string, sessionId: string): Promise<GuestClosed | null> {
    const db = this.prisma.forTenant(restaurantId);
    const session = await db.guestSession.findFirst({
      where: { id: sessionId, restaurantId },
      select: { check: { select: { id: true, status: true, closedAt: true } } },
    });
    const check = session?.check;
    if (check?.status !== "CLOSED" || !check.closedAt || Date.now() - check.closedAt.getTime() > CLOSED_SHOWN_MS) return null;
    const lines = await db.orderItem.findMany({
      where: {
        restaurantId,
        status: { not: "VOID" },
        order: { restaurantId, checkId: check.id, guestSessionId: sessionId, status: "ACCEPTED" },
      },
      orderBy: [{ order: { createdAt: "asc" } }, { position: "asc" }],
      select: { menuItemId: true, name: true, quantity: true },
    });
    // One plate per dish, however many orders it came in
    const items = new Map<string, GuestClosed["items"][number]>();
    for (const line of lines) {
      const seen = items.get(line.menuItemId);
      items.set(line.menuItemId, seen ? { ...seen, quantity: seen.quantity + line.quantity } : { ...line });
    }
    return { closedAt: check.closedAt.toISOString(), items: [...items.values()] };
  }

  async join(address: GuestAddress, guess: string): Promise<void> {
    const { restaurantId, tableId, sessionId } = await this.requireSession(address);
    const result = await this.events.transaction(restaurantId, async (tx, record): Promise<JoinResult> => {
      const check = await this.checks.lockOpen(tx, restaurantId, tableId);
      // No open table looks the same as a wrong code
      if (!check) return "WRONG_CODE";
      const admitted = await tx.guestSession.count({ where: { id: sessionId, restaurantId, checkId: check.id } });
      if (admitted > 0) return "ADMITTED";

      const result = tryJoin(check, guess);
      if (result === "WRONG_CODE") {
        await tx.check.update({ where: { id: check.id }, data: { failedJoinAttempts: { increment: 1 } } });
      }
      if (result === "ADMITTED") {
        await tx.guestSession.update({ where: { id: sessionId }, data: { checkId: check.id } });
        // An order already waiting from this phone needs no approval any more (one at most: the
        // database allows a single PENDING order per phone)
        const waiting = await tx.order.findFirst({
          where: { restaurantId, guestSessionId: sessionId, status: "PENDING" },
          select: { id: true },
        });
        if (waiting) {
          await tx.order.update({
            where: { id: waiting.id },
            data: { status: "ACCEPTED", checkId: check.id, decidedAt: new Date() },
          });
          record({ type: "ORDER_ACCEPTED", tableId, payload: { orderId: waiting.id, checkId: check.id } });
        }
      }
      return result;
    });
    // Thrown after the commit: inside, it would roll the failed attempt back and make guessing free
    if (result === "WRONG_CODE") throw refuse({ reason: "WRONG_CODE", message: "Kod yanlış. Masadaki arkadaşınızın ekranından bakın." });
    if (result === "LOCKED") {
      throw refuse({ reason: "CODE_LOCKED", message: "Kod kilitlendi. Siparişinizi gönderin, garson onaylasın." });
    }
  }
}
