import { Injectable } from "@nestjs/common";
import type { PlaceOrderInput } from "@repo/shared/ordering";
import { EventsService } from "../../../shared/events/events.service";
import { isUniqueViolation } from "../../../shared/prisma/errors";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { MenuService } from "../../menu/menu.service";
import { buildOrder } from "../domain/order-lines";
import { CheckRepository } from "../infrastructure/check-repository";
import { GuestTableService, type GuestAddress } from "./guest-table.service";
import { refuse } from "./refusal";

@Injectable()
export class PlaceOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly guests: GuestTableService,
    private readonly menu: MenuService,
    private readonly checks: CheckRepository,
  ) {}

  async place(address: GuestAddress, idempotencyKey: string, input: PlaceOrderInput): Promise<void> {
    const { restaurantId, tableId, sessionId } = await this.guests.requireSession(address);
    const alreadySent = async () =>
      (await this.prisma
        .forTenant(restaurantId)
        .order.count({ where: { restaurantId, guestSessionId: sessionId, idempotencyKey } })) > 0;

    // Before looking at the menu: a retry succeeds even if a dish sold out in between
    if (await alreadySent()) return;

    const { categories } = await this.menu.getMenu(restaurantId);
    const order = buildOrder(input.lines, categories.flatMap((category) => category.items));
    if (!order.ok) {
      throw refuse({
        reason: "MENU_CHANGED",
        message: "Listenizdeki bazı ürünler artık sipariş edilemiyor.",
        problems: order.problems,
      });
    }
    // Never charge a price the guest hasn't seen
    if (order.totalKurus !== input.expectedTotalKurus) {
      throw refuse({
        reason: "PRICE_CHANGED",
        message: "Fiyatlar değişti. Yeni tutara bakıp tekrar gönderin.",
        totalKurus: order.totalKurus,
      });
    }

    try {
      await this.events.transaction(restaurantId, async (tx, record) => {
        // Locked, so the check can't close between this look and the insert
        const check = await this.checks.lockOpen(tx, restaurantId, tableId);
        const isAdmitted =
          check !== null &&
          (await tx.guestSession.count({ where: { id: sessionId, restaurantId, checkId: check.id } })) > 0;
        const { id: orderId } = await tx.order.create({
          data: {
            restaurantId,
            tableId,
            guestSessionId: sessionId,
            idempotencyKey,
            ...(isAdmitted
              ? { status: "ACCEPTED", checkId: check.id, decidedAt: new Date() }
              : { status: "PENDING" }),
          },
          select: { id: true },
        });
        await tx.orderItem.createMany({
          data: order.lines.map((line, position) => ({ ...line, restaurantId, orderId, position })),
        });
        // Straight onto the bill: a payment being typed at the desk must see the new total
        if (isAdmitted) await this.checks.bumpVersion(tx, restaurantId, [check.id]);
        // Also for an admitted phone's order, which is accepted at once: either way it is new to
        // the staff, and new work for the kitchen once accepted
        record({ type: "ORDER_PLACED", tableId, payload: { orderId } });
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Two indexes can refuse: the same send arriving twice at once (fine, the other one won)...
      if (await alreadySent()) return;
      // ...or a second order while the first still waits for approval
      throw refuse({ reason: "ORDER_WAITING", message: "Önceki siparişiniz garson onayı bekliyor." });
    }
  }
}
