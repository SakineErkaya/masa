// One business day. The reporting module will return this shape; until then sample-sales.ts does.
export type DailySales = {
  // Calendar day in the restaurant's time zone, YYYY-MM-DD
  date: string;
  revenueKurus: number;
  checkCount: number;
};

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
