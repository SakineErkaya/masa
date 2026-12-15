import { describe, expect, it } from "vitest";
import { sampleSales } from "./sample-sales";
import { axisTicks, changePercent, splitPeriods, total } from "./sales";

describe("sales", () => {
  const days = sampleSales("2026-12-15", 60);

  it("ends yesterday and has one entry per day", () => {
    expect(days).toHaveLength(60);
    expect(days.at(-1)?.date).toBe("2026-12-14");
    expect(new Set(days.map((day) => day.date)).size).toBe(60);
  });

  it("keeps money in whole kuruş", () => {
    expect(days.every((day) => Number.isSafeInteger(day.revenueKurus))).toBe(true);
  });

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

  it("picks round axis values that cover the maximum", () => {
    expect(axisTicks(130)).toEqual([0, 50, 100, 150]);
    expect(axisTicks(6_200_000)).toEqual([0, 2_000_000, 4_000_000, 6_000_000, 8_000_000]);
    expect(axisTicks(3)).toEqual([0, 1, 2, 3]);
    expect(axisTicks(0)).toEqual([0, 1]);
  });
});
