import type { OrderState, StaffOrder } from "@repo/shared/ordering";
import { matchesSearch } from "@/shared/lib";

// "open": everything somebody still has to do something about
export type StateFilter = "open" | "all" | Extract<OrderState, "WAITING" | "RECEIVED" | "PREPARING" | "READY" | "SERVED">;

const isDone = (order: StaffOrder) => ["SERVED", "CANCELLED", "REJECTED"].includes(order.state);

export function filterOrders(orders: readonly StaffOrder[], filter: StateFilter, search: string): StaffOrder[] {
  return orders.filter((order) => {
    if (filter === "open" ? isDone(order) : filter !== "all" && order.state !== filter) return false;
    return matchesSearch([order.tableName, ...order.items.map((item) => item.name)].join(" "), search);
  });
}

export const countIn = (orders: readonly StaffOrder[], ...states: OrderState[]) =>
  orders.filter((order) => states.includes(order.state)).length;

// "2 × Mercimek, 1 × Ayran"; cancelled items are left out
export const itemSummary = (order: StaffOrder) =>
  order.items
    .filter((item) => !item.isCancelled)
    .map((item) => `${item.quantity} × ${item.name}`)
    .join(", ") || "Ürün kalmadı";

// Both times come from the server, so a tablet with a wrong clock still counts right
export const minutesBetween = (from: string, now: string) =>
  Math.max(0, Math.floor((Date.parse(now) - Date.parse(from)) / 60_000));

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return "Şimdi";
  if (minutes < 60) return `${minutes} dk`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} sa${rest > 0 ? ` ${rest} dk` : ""}`;
}
