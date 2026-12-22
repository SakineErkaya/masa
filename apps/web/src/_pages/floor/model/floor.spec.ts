import type { FloorTable } from "@repo/shared/floor";
import type { StaffOrder } from "@repo/shared/ordering";
import { describe, expect, it } from "vitest";
import { chairsOf } from "./chairs";
import { boxAround, fits, layoutOf, nearestFit } from "./placement";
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

const at = (id: string, x: number, y: number, w = 2, h = 2, areaId = "salon"): FloorTable => ({
  ...table(id),
  areaId,
  x,
  y,
  w,
  h,
});

describe("placement", () => {
  const others = [at("a", 0, 0), at("b", 4, 0), { ...table("off"), x: null, y: null }];

  it("lets tables touch but not overlap, and keeps them on the grid", () => {
    expect(fits("new", { x: 2, y: 0, w: 2, h: 2 }, others)).toBe(true);
    expect(fits("new", { x: 1, y: 1, w: 2, h: 2 }, others)).toBe(false);
    // A table may stay where it is: it doesn't collide with itself
    expect(fits("a", { x: 0, y: 0, w: 2, h: 2 }, others)).toBe(true);
    expect(fits("new", { x: 23, y: 0, w: 2, h: 2 }, others)).toBe(false);
    expect(fits("new", { x: 10, y: 10, w: 7, h: 2 }, others)).toBe(false);
  });

  it("finds the nearest free spot for a tap on a taken cell", () => {
    expect(nearestFit("new", { x: 0, y: 0, w: 2, h: 2 }, others)).toEqual({ x: 2, y: 0, w: 2, h: 2 });
    expect(nearestFit("new", { x: 30, y: 30, w: 2, h: 2 }, others)).toEqual({ x: 22, y: 14, w: 2, h: 2 });
    const full = Array.from({ length: 12 * 8 }, (_, i) => at(`t${i}`, (i % 12) * 2, Math.floor(i / 12) * 2));
    expect(nearestFit("new", { x: 0, y: 0, w: 2, h: 2 }, full)).toBeNull();
  });

  it("centres a tapped table on the cell and keeps it on the grid", () => {
    expect(boxAround({ x: 10, y: 5 }, { w: 4, h: 2 })).toEqual({ x: 8, y: 4, w: 4, h: 2 });
    expect(boxAround({ x: 0, y: 15 }, { w: 2, h: 2 })).toEqual({ x: 0, y: 14, w: 2, h: 2 });
    // A whole table as the size: its own x and y (null when off the plan) must not win
    const offPlan: FloorTable = { ...at("t", 0, 0), x: null, y: null };
    expect(boxAround({ x: 10, y: 5 }, offPlan)).toEqual({ x: 9, y: 4, w: 2, h: 2 });
  });

  it("sends only the placed tables of the area", () => {
    const tables = [at("a", 0, 0), at("g", 5, 5, 2, 2, "garden"), { ...table("off"), x: null, y: null }];
    expect(layoutOf(tables, "salon")).toEqual([{ id: "a", x: 0, y: 0, w: 2, h: 2, shape: "RECT" }]);
  });
});
