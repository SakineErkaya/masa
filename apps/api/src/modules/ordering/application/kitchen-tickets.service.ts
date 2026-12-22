import { Injectable } from "@nestjs/common";
import { kitchenTicketsSchema, type KitchenTickets } from "@repo/shared/ordering";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { TablesService } from "../../floor/tables.service";
import { modifiersSchema } from "../infrastructure/order-view";

// What the kitchen screen shows. A read of the orders, so it lives with them in `ordering`.
@Injectable()
export class KitchenTicketsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tables: TablesService,
  ) {}

  async list(restaurantId: string): Promise<KitchenTickets> {
    const orders = await this.prisma.forTenant(restaurantId).order.findMany({
      // Approved and still on an open table: a closed table has nothing left to cook
      where: { restaurantId, status: "ACCEPTED", check: { status: "OPEN" } },
      // Oldest first: the longest wait is top left
      orderBy: { decidedAt: "asc" },
      select: {
        id: true,
        tableId: true,
        decidedAt: true,
        items: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            name: true,
            quantity: true,
            modifiers: true,
            note: true,
            station: true,
            status: true,
            readyAt: true,
            servedAt: true,
          },
        },
      },
    });
    const names = await this.tables.namesById(
      restaurantId,
      orders.map((order) => order.tableId),
    );
    return kitchenTicketsSchema.parse({
      now: new Date().toISOString(),
      tickets: orders.map((order) => ({
        orderId: order.id,
        tableId: order.tableId,
        tableName: names.get(order.tableId) ?? "",
        // Always set when an order is accepted; the fallback only keeps the type honest
        acceptedAt: (order.decidedAt ?? new Date()).toISOString(),
        items: order.items.map(({ modifiers, readyAt, servedAt, ...item }) => ({
          ...item,
          choices: modifiersSchema.parse(modifiers).map(({ name }) => name),
          readyAt: readyAt?.toISOString() ?? null,
          servedAt: servedAt?.toISOString() ?? null,
        })),
      })),
    });
  }
}
