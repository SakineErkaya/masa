import type { ItemStatus } from "@repo/shared/ordering";

// Forward only. VOID is possible until the plate is on the table; after that it is a matter for the bill.
const NEXT: Record<ItemStatus, readonly ItemStatus[]> = {
  NEW: ["FIRED", "VOID"],
  FIRED: ["READY", "VOID"],
  READY: ["SERVED", "VOID"],
  SERVED: [],
  VOID: [],
};

export const canMove = (from: ItemStatus, to: ItemStatus) => NEXT[from].includes(to);

// The states an item may come from, to ask the database for exactly those rows
export const statesBefore = (to: ItemStatus) =>
  (Object.keys(NEXT) as ItemStatus[]).filter((from) => canMove(from, to));

export type OrderProgress = "RECEIVED" | "PREPARING" | "READY" | "SERVED" | "CANCELLED";

// One word for a whole accepted order, worked out from its items instead of stored next to them,
// so the two can never disagree. READY means everything still owed is ready to bring.
export function orderProgress(statuses: readonly ItemStatus[]): OrderProgress {
  const live = statuses.filter((status) => status !== "VOID");
  if (live.length === 0) return "CANCELLED";
  if (live.every((status) => status === "SERVED")) return "SERVED";
  if (live.every((status) => status === "SERVED" || status === "READY")) return "READY";
  return live.every((status) => status === "NEW") ? "RECEIVED" : "PREPARING";
}
