"use client";

import { formatKurus } from "@repo/shared/money";
import { longDay, shortDay } from "../model/format-day";
import { axisTicks, type DailySales } from "../model/sales";
import { DayPlot } from "./day-plot";

const number = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
// Axis only: 4000000 kuruş -> "40 bin ₺"
function shortLira(kurus: number) {
  const lira = kurus / 100;
  return lira >= 1000 ? `${number.format(lira / 1000)} bin ₺` : `${number.format(lira)} ₺`;
}

export function RevenueChart({ days }: { days: DailySales[] }) {
  const ticks = axisTicks(Math.max(...days.map((day) => day.revenueKurus)));
  const max = ticks.at(-1) ?? 1;
  // Percent of the plot, matching the 0..100 viewBox below
  const x = (index: number) => ((index + 0.5) / days.length) * 100;
  const y = (day: DailySales) => 100 - (day.revenueKurus / max) * 100;
  const line = days.map((day, index) => `${index === 0 ? "M" : "L"}${x(index)} ${y(day)}`).join("");

  return (
    <DayPlot
      label={`Günlük ciro, ${days.length} gün`}
      dayCount={days.length}
      ticks={ticks}
      formatTick={shortLira}
      // One label a week, counted back from the last day
      dayLabel={(index) => ((days.length - 1 - index) % 7 === 0 ? shortDay(days[index]!.date) : undefined)}
      tooltip={(index) => {
        const day = days[index]!;
        return (
          <>
            <span className="text-sm font-semibold tabular-nums">{formatKurus(day.revenueKurus)}</span>
            <span className="text-muted-foreground">{longDay(day.date)}</span>
            <span className="text-muted-foreground">{day.checkCount} adisyon</span>
          </>
        );
      }}
    >
      {(active) => (
        <>
          {/* Stretched to the box; non-scaling-stroke keeps the line 2px wide everywhere */}
          <svg
            aria-hidden
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible motion-safe:animate-wipe"
          >
            <path d={`${line}L${x(days.length - 1)} 100L${x(0)} 100Z`} className="fill-chart-1/10" />
            <path
              d={line}
              fill="none"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="stroke-chart-1"
            />
          </svg>
          {active !== undefined && (
            <>
              <span className="absolute inset-y-0 w-px bg-ring/50" style={{ left: `${x(active)}%` }} />
              <span
                className="absolute size-2.5 -translate-1/2 rounded-full bg-chart-1 ring-2 ring-card"
                style={{ left: `${x(active)}%`, top: `${y(days[active]!)}%` }}
              />
            </>
          )}
        </>
      )}
    </DayPlot>
  );
}
