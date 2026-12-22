import type { FloorTable } from "@repo/shared/floor";
import type { StaffOrder } from "@repo/shared/ordering";
import { describe, expect, it } from "vitest";
import { chairsOf } from "./chairs";
import { floorCounts, shortMinutes, tableStatuses } from "./table-status";

describe("chairsOf", () => {
  it("puts one chair on each side of a four-seat square", () => {
    expect(chairsOf({ shape: "RECT", w: 2, h: 2, seats: 4 })).toEqual([
      { side: 0, at: 0.5 },
      { side: 1, at: 0.5 },
      { side: 2, at: 0.5 },
      { side: 3, at: 0.5 },
    ]);
  });

  it("seats a long table along its long sides, and always as many as asked", () => {
    const chairs = chairsOf({ shape: "RECT", w: 6, h: 2, seats: 10 });
    const perSide = [0, 1, 2, 3].map((side) => chairs.filter((c) => "side" in c && c.side === side).length);
    expect(perSide).toEqual([4, 1, 4, 1]);
    for (const seats of [1, 2, 3, 5, 7, 12]) {
      expect(chairsOf({ shape: "RECT", w: 3, h: 2, seats })).toHaveLength(seats);
    }
  });

  it("spaces chairs evenly around a round table", () => {
    expect(chairsOf({ shape: "ROUND", w: 2, h: 2, seats: 4 })).toEqual([
      { turn: 0 },
      { turn: 0.25 },
      { turn: 0.5 },
      { turn: 0.75 },
    ]);
  });
});

const table = (id: string, seats = 4): FloorTable => ({
  id,
  name: id,
  seats,
  areaId: "salon",
  shape: "RECT",
  x: 0,
  y: 0,
  w: 2,
  h: 2,
});
const order = (tableId: string, state: StaffOrder["state"]) => ({ tableId, state }) as StaffOrder;
const bill = (checkId: string, totalKurus: number, remainingKurus: number) => ({
  checkId,
  tableId: "",
  tableName: "",
  openedAt: "",
  version: 1,
  totalKurus,
  paidKurus: totalKurus - remainingKurus,
  remainingKurus,
});
const NOW = "2026-12-22T12:00:00.000Z";

describe("tableStatuses", () => {
  const tables = ["free", "open", "waiting", "paid", "early"].map((id) => table(id));
  const checks = ["open", "waiting", "paid"].map((id) => ({ id: `c-${id}`, tableId: id, openedAt: "2026-12-22T11:18:00.000Z" }));
  const orders = [order("waiting", "WAITING"), order("early", "WAITING"), order("open", "RECEIVED")];

  it("tells free, taken, waiting and paid tables apart", () => {
    const bills = [bill("c-open", 10_000, 10_000), bill("c-paid", 64_000, 0)];
    const statuses = tableStatuses(tables, checks, orders, bills, NOW);
    expect(Object.fromEntries([...statuses].map(([id, s]) => [id, s.kind]))).toEqual({
      free: "free",
      open: "open",
      waiting: "waiting",
      paid: "paid",
      // An order from a phone before the check is open still needs someone
      early: "waiting",
    });
    expect(statuses.get("open")).toMatchObject({ minutes: 42 });
    expect(statuses.get("early")).toMatchObject({ waiting: 1, minutes: null });
  });

  it("knows who is seated without the bills, for roles that can't see money", () => {
    const statuses = tableStatuses(tables, checks, orders, null, NOW);
    expect(statuses.get("paid")).toMatchObject({ kind: "open", bill: null });
  });

  it("doesn't call an empty check paid", () => {
    const statuses = tableStatuses(tables, checks, [], [bill("c-paid", 0, 0)], NOW);
    expect(statuses.get("paid")?.kind).toBe("open");
  });

  it("counts free tables and seats for the cards", () => {
    const statuses = tableStatuses([...tables, table("big", 10)], checks, orders, null, NOW);
    expect(floorCounts([...tables, table("big", 10)], statuses)).toEqual({ free: 2, taken: 4, waiting: 2, seatsFree: 14 });
  });
});

describe("shortMinutes", () => {
  it.each([
    [5, "5 dk"],
    [60, "1 sa"],
    [95, "1 sa 35 dk"],
    [7507, "5 gün"],
  ])("%i → %s", (minutes, text) => {
    expect(shortMinutes(minutes)).toBe(text);
  });
});
