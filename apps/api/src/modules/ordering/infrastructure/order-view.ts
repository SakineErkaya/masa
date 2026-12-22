import type { GuestOrder, OrderState } from "@repo/shared/ordering";
import { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client";
import { orderProgress } from "../domain/item-status";
import { totalKurus } from "../domain/order-lines";

export const orderFields = {
  id: true,
  tableId: true,
  status: true,
  createdAt: true,
  items: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      menuItemId: true,
      name: true,
      quantity: true,
      unitPriceKurus: true,
      vatRate: true,
      station: true,
      modifiers: true,
      note: true,
      status: true,
    },
  },
} as const satisfies Prisma.OrderSelect;
type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderFields }>;

// The JSON column has no type in the database; we wrote it, but check it on the way out
export const modifiersSchema = z.array(z.object({ name: z.string() }));

function stateOf(order: OrderRow): OrderState {
  if (order.status === "PENDING") return "WAITING";
  if (order.status === "REJECTED") return "REJECTED";
  return orderProgress(order.items.map((item) => item.status));
}

// Database row -> what both the guest's and the staff's screens show. Each side's schema then
// keeps its own fields: guests never get station, VAT rate or item status.
export function toOrderView(order: OrderRow) {
  return {
    id: order.id,
    state: stateOf(order),
    createdAt: order.createdAt.toISOString(),
    totalKurus: totalKurus(order.items.filter((item) => item.status !== "VOID")),
    items: order.items.map(({ modifiers, ...item }) => ({
      ...item,
      choices: modifiersSchema.parse(modifiers).map(({ name }) => name),
      isCancelled: item.status === "VOID",
    })),
  } satisfies GuestOrder;
}
