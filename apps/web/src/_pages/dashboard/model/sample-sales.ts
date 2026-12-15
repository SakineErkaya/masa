import type { DailySales } from "./sales";

// SAMPLE DATA, labelled as such on the page. There are no orders yet, so nothing here is real.
// Delete this file when the reporting API exists; the charts only know the DailySales type.

const DAY_MS = 24 * 60 * 60 * 1000;
// Average checks per weekday, Sunday first: quiet Mondays, busy Fridays and Saturdays
const checksByWeekday = [96, 58, 64, 71, 78, 112, 128];

// Same input, same output: the numbers do not change on every refresh
export function sampleSales(today: string, dayCount: number): DailySales[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: dayCount }, (_, index) => {
    // Ends yesterday: today is not over, so it would always look like a drop
    const day = new Date(end - (dayCount - index) * DAY_MS);
    const dayNumber = day.getTime() / DAY_MS;
    const wave = ((dayNumber * 37) % 19) - 9; // -9..9
    const checkCount = (checksByWeekday[day.getUTCDay()] ?? 0) + wave + Math.round(index / 8);
    const averageCheckKurus = 46_000 + ((dayNumber * 53) % 17) * 400;
    return { date: day.toISOString().slice(0, 10), checkCount, revenueKurus: checkCount * averageCheckKurus };
  });
}
