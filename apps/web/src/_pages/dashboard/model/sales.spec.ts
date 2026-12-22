import { describe, expect, it } from "vitest";
import { averageCheck, axisTicks, changePercent, splitPeriods, total, wholeShares, type DailySales } from "./sales";

// 60 days as the report sends them: oldest first, ending 2026-12-14
const days: DailySales[] = Array.from({ length: 60 }, (_, index) => ({
  date: new Date(Date.UTC(2026, 11, 14 - 59 + index)).toISOString().slice(0, 10),
  revenueKurus: 10_000 * index,
  checkCount: index % 3,
}));

describe("sales", () => {
  it("splits into two periods that touch but do not overlap", () => {
    const { current, previous } = splitPeriods(days, 7);
    expect(current.map((day) => day.date)).toEqual(days.slice(53).map((day) => day.date));
    expect(previous.at(-1)?.date).toBe("2026-12-07");
    expect(previous).toHaveLength(7);
  });

  it("adds up one measure", () => {
    const day = { date: "2026-12-14", revenueKurus: 150, checkCount: 2 };
    expect(total([day, day], "revenueKurus")).toBe(300);
    expect(total([day, day], "checkCount")).toBe(4);
  });

  it("compares two totals", () => {
    expect(changePercent(110, 100)).toBe(10);
    expect(changePercent(90, 100)).toBe(-10);
    expect(changePercent(90, 0)).toBeUndefined();
  });

  it("gives the average check, or nothing without checks", () => {
    expect(averageCheck([{ date: "2026-12-14", revenueKurus: 1_000, checkCount: 3 }])).toBe(333);
    expect(averageCheck([{ date: "2026-12-14", revenueKurus: 0, checkCount: 0 }])).toBeUndefined();
  });

  it("splits into whole percents that add up to 100", () => {
    expect(wholeShares([1, 1, 1])).toEqual([34, 33, 33]);
    expect(wholeShares([620, 380])).toEqual([62, 38]);
    expect(wholeShares([1, 0])).toEqual([100, 0]);
    expect(wholeShares([0, 0])).toEqual([0, 0]);
  });

  it("picks round axis values that cover the maximum", () => {
    expect(axisTicks(130)).toEqual([0, 50, 100, 150]);
    expect(axisTicks(6_200_000)).toEqual([0, 2_000_000, 4_000_000, 6_000_000, 8_000_000]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(0)).toEqual([0, 1]);
  });
});
