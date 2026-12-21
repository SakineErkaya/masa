import type { ItemStatus } from "@repo/shared/ordering";

// Forward moves. The kitchen may skip FIRED: one tap on its screen makes a plate READY.
// VOID is possible until the plate is on the table; after that it is a matter for the bill.
const NEXT: Record<ItemStatus, readonly ItemStatus[]> = {
  NEW: ["FIRED", "READY", "VOID"],
  FIRED: ["READY", "VOID"],
  READY: ["SERVED", "VOID"],
  SERVED: [],
  VOID: [],
};

// The one way back: a plate marked ready by mistake. Only when the request names where it comes
// from, so a stale screen asking for FIRED can't quietly pull a ready plate back.
const BACK: Partial<Record<ItemStatus, ItemStatus>> = { READY: "FIRED" };

export const canMove = (from: ItemStatus, to: ItemStatus) => NEXT[from].includes(to) || BACK[from] === to;

// The states an item may come from when the request doesn't say: forward moves only
export const statesBefore = (to: ItemStatus) =>
  (Object.keys(NEXT) as ItemStatus[]).filter((from) => NEXT[from].includes(to));

// When the item got there, for the kitchen's "last finished" list and later for timings.
// Going back from READY forgets the time it was ready.
export function stampsFor(to: ItemStatus, now: Date): { readyAt?: Date | null; servedAt?: Date } {
  if (to === "READY") return { readyAt: now };
  if (to === "FIRED") return { readyAt: null };
  if (to === "SERVED") return { servedAt: now };
  return {};
}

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
