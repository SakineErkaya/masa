import type { Bills } from "@repo/shared/billing";
import type { FloorTable } from "@repo/shared/floor";
import type { StaffOrder } from "@repo/shared/ordering";

type Check = { id: string; tableId: string; openedAt: string };
type Bill = Bills["bills"][number];

// What the live plan says about one table, one color each (same meanings as the cash desk)
export type TableStatus =
  | { kind: "free"; waiting: number }
  // waiting: orders the staff still has to approve. A phone may order before a check is open.
  | { kind: "waiting"; waiting: number; minutes: number | null; bill: Bill | null }
  | { kind: "open"; minutes: number; bill: Bill | null }
  // Everything paid: only closing is left
  | { kind: "paid"; minutes: number; bill: Bill };

export const minutesBetween = (from: string, to: string) =>
  Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 60_000));

// `bills` is null for roles that may not see money (waiters, kitchen): the plan still shows
// which tables are taken, just not how much they owe.
export function tableStatuses(
  tables: readonly FloorTable[],
  checks: readonly Check[],
  orders: readonly StaffOrder[],
  bills: Bills["bills"] | null,
  now: string,
): Map<string, TableStatus> {
  const statuses = new Map<string, TableStatus>();
  for (const table of tables) {
    const check = checks.find(({ tableId }) => tableId === table.id);
    const waiting = orders.filter((order) => order.tableId === table.id && order.state === "WAITING").length;
    const bill = (check && bills?.find(({ checkId }) => checkId === check.id)) || null;
    const minutes = check ? minutesBetween(check.openedAt, now) : null;

    if (waiting > 0) statuses.set(table.id, { kind: "waiting", waiting, minutes, bill });
    else if (!check || minutes === null) statuses.set(table.id, { kind: "free", waiting: 0 });
    else if (bill && bill.totalKurus > 0 && bill.remainingKurus === 0) statuses.set(table.id, { kind: "paid", minutes, bill });
    else statuses.set(table.id, { kind: "open", minutes, bill });
  }
  return statuses;
}

// "42 dk", "1 sa 5 dk", "2 gün": short enough for a tag on a small table
export function shortMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} dk`;
  if (minutes >= 24 * 60) return `${Math.floor(minutes / (24 * 60))} gün`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} sa` : `${Math.floor(minutes / 60)} sa ${rest} dk`;
}

export type FloorCounts = { free: number; taken: number; waiting: number; seatsFree: number };

// For the stat cards: how full the restaurant is
export function floorCounts(tables: readonly FloorTable[], statuses: Map<string, TableStatus>): FloorCounts {
  let free = 0;
  let seatsFree = 0;
  let waiting = 0;
  for (const table of tables) {
    const status = statuses.get(table.id);
    if (status?.kind === "free") {
      free++;
      seatsFree += table.seats;
    }
    if (status?.kind === "waiting") waiting += status.waiting;
  }
  return { free, taken: tables.length - free, waiting, seatsFree };
}
