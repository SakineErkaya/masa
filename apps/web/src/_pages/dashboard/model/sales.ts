import type { DailySales } from "@repo/shared/reporting";

export type { DailySales };

export type Measure = "revenueKurus" | "checkCount";

// The last `length` days and the same number of days before them. Expects days oldest first.
export function splitPeriods(days: DailySales[], length: number) {
  return { current: days.slice(-length), previous: days.slice(-2 * length, -length) };
}

export const total = (days: DailySales[], measure: Measure) => days.reduce((sum, day) => sum + day[measure], 0);

// Whole percent; undefined when there is nothing to compare with
export function changePercent(current: number, previous: number): number | undefined {
  return previous === 0 ? undefined : Math.round(((current - previous) / previous) * 100);
}

// Axis values from 0 up to at least `max`, in steps people read easily (1, 2 or 5 times a power of ten)
export function axisTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, (([1, 2, 5].find((factor) => factor * power >= rough) ?? 10) * power));
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

// Kuruş per closed check, rounded; undefined when nothing closed
export function averageCheck(days: DailySales[]): number | undefined {
  const checks = total(days, "checkCount");
  return checks === 0 ? undefined : Math.round(total(days, "revenueKurus") / checks);
}

// Whole percents that add up to exactly 100 (largest remainder): 33 + 33 + 34, never 99
export function wholeShares(amounts: readonly number[]): number[] {
  const sum = amounts.reduce((a, b) => a + b, 0);
  if (sum === 0) return amounts.map(() => 0);
  const exact = amounts.map((amount) => (amount / sum) * 100);
  const shares = exact.map(Math.floor);
  let left = 100 - shares.reduce((a, b) => a + b, 0);
  const byRemainder = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
  for (const { index } of byRemainder) {
    if (left-- <= 0) break;
    shares[index] = (shares[index] ?? 0) + 1;
  }
  return shares;
}
