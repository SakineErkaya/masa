import { Injectable, NotFoundException } from "@nestjs/common";
import type { GuestTableState, WaiterCall, WaiterCallReason } from "@repo/shared/ordering";
import { EventsService } from "../../../shared/events/events.service";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { TablesService } from "../../floor/tables.service";
import { GuestTableService, type GuestAddress } from "./guest-table.service";

// "Garson çağır" and "Hesap iste" from the table, "Gittim" from the floor
@Injectable()
export class WaiterCallsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly guests: GuestTableService,
    private readonly tables: TablesService,
  ) {}

  // One statement, so two phones tapping at once still make one call: the partial unique index
  // (one open call per table) turns the second insert into an update of the first. A bill
  // request wins over a plain call; a plain call never turns a bill request back.
  async call(address: GuestAddress, reason: WaiterCallReason): Promise<GuestTableState> {
    const { restaurantId, tableId, sessionId } = await this.guests.requireSession(address);
    await this.events.transaction(restaurantId, async (tx, record) => {
      const [call] = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "WaiterCall" ("id", "restaurantId", "tableId", "guestSessionId", "reason")
        VALUES (uuidv7(), ${restaurantId}::uuid, ${tableId}::uuid, ${sessionId}::uuid, ${reason}::"WaiterCallReason")
        ON CONFLICT ("tableId") WHERE "resolvedAt" IS NULL
        DO UPDATE SET "reason" = CASE WHEN EXCLUDED."reason" = 'BILL' THEN 'BILL'::"WaiterCallReason" ELSE "WaiterCall"."reason" END
        RETURNING "id"`;
      if (!call) throw new Error("WaiterCall upsert returned no row");
      record({ type: "WAITER_CALLED", tableId, payload: { callId: call.id } });
    });
    return this.guests.getState(address);
  }

  // "Vazgeç" on any phone at the table: the call is the table's, not one phone's
  async cancel(address: GuestAddress): Promise<GuestTableState> {
    const { restaurantId, tableId } = await this.guests.requireSession(address);
    await this.events.transaction(restaurantId, async (tx, record) => {
      const open = await tx.waiterCall.findFirst({ where: { restaurantId, tableId, resolvedAt: null }, select: { id: true } });
      if (!open) return;
      // Conditional: staff may have closed it a moment ago
      const { count } = await tx.waiterCall.updateMany({ where: { id: open.id, resolvedAt: null }, data: { resolvedAt: new Date() } });
      if (count > 0) record({ type: "WAITER_CALL_RESOLVED", tableId, payload: { callId: open.id } });
    });
    return this.guests.getState(address);
  }

  // Oldest first: the table that has waited longest is at the top
  async list(restaurantId: string): Promise<{ calls: WaiterCall[] }> {
    const calls = await this.prisma.forTenant(restaurantId).waiterCall.findMany({
      where: { restaurantId, resolvedAt: null },
      orderBy: { createdAt: "asc" },
      select: { id: true, tableId: true, reason: true, createdAt: true },
    });
    const names = await this.tables.namesById(restaurantId, [...new Set(calls.map((c) => c.tableId))]);
    return {
      calls: calls.map((call) => ({
        ...call,
        tableName: names.get(call.tableId) ?? "Masa",
        createdAt: call.createdAt.toISOString(),
      })),
    };
  }

  // Two waiters tapping "Gittim" at once: both are fine, the call is closed once
  async resolve(restaurantId: string, callId: string, userId: string): Promise<void> {
    await this.events.transaction(restaurantId, async (tx, record) => {
      const call = await tx.waiterCall.findFirst({ where: { id: callId, restaurantId }, select: { tableId: true } });
      if (!call) throw new NotFoundException();
      const { count } = await tx.waiterCall.updateMany({
        where: { id: callId, restaurantId, resolvedAt: null },
        data: { resolvedAt: new Date(), resolvedById: userId },
      });
      if (count > 0) record({ type: "WAITER_CALL_RESOLVED", tableId: call.tableId, payload: { callId } });
    });
  }
}
