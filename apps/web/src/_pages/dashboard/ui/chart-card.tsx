import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { DailySales } from "../model/sales";
import { longDay } from "../model/format-day";

// Title, the period's total, how it compares, then the chart. The hidden table gives
// screen readers every value that sighted people get from the tooltip.
export function ChartCard({
  title,
  value,
  change,
  comparedTo,
  days,
  formatValue,
  legend,
  children,
}: {
  title: string;
  value: string;
  change?: number;
  comparedTo: string;
  days: DailySales[];
  formatValue: (day: DailySales) => string;
  legend?: ReactNode;
  children: ReactNode;
}) {
  const Trend = change !== undefined && change < 0 ? TrendingDownIcon : TrendingUpIcon;
  return (
    <article className="grid min-w-0 content-start gap-5 rounded-xl border bg-card p-4 motion-safe:animate-reveal">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="grid gap-1">
          <h3 className="text-sm text-muted-foreground">{title}</h3>
          <p className="text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">{value}</p>
          {change !== undefined && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Trend aria-hidden className="size-3.5" />
              {comparedTo} {change === 0 ? "aynı" : `%${Math.abs(change)} ${change > 0 ? "fazla" : "az"}`}
            </p>
          )}
        </div>
        {legend}
      </div>
      {children}
      {/* Wrapped: a table ignores the 1px size that sr-only sets */}
      <div className="sr-only">
        <table>
          <caption>{title}</caption>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <th scope="row">{longDay(day.date)}</th>
                <td>{formatValue(day)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
