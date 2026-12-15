"use client";

import { longDay, weekday } from "../model/format-day";
import { axisTicks, type DailySales } from "../model/sales";
import { DayPlot } from "./day-plot";
import { weekColors } from "./week-colors";

const bar = "w-2/5 max-w-5 origin-bottom rounded-t-sm motion-safe:animate-fill-y";

// Each day next to the same weekday one week earlier: a Saturday only compares with a Saturday
export function WeeklySalesChart({ current, previous }: { current: DailySales[]; previous: DailySales[] }) {
  const ticks = axisTicks(Math.max(...[...current, ...previous].map((day) => day.checkCount)));
  const max = ticks.at(-1) ?? 1;
  const height = (day?: DailySales) => `${((day?.checkCount ?? 0) / max) * 100}%`;

  return (
    <DayPlot
      label="Haftalık satış, adisyon sayısı"
      dayCount={current.length}
      ticks={ticks}
      formatTick={String}
      dayLabel={(index) => weekday(current[index]!.date)}
      tooltip={(index) => (
        <>
          <span className="text-sm font-semibold tabular-nums">{current[index]!.checkCount} adisyon</span>
          <span className="text-muted-foreground">{longDay(current[index]!.date)}</span>
          <span className="text-muted-foreground">Önceki hafta {previous[index]?.checkCount ?? 0}</span>
        </>
      )}
    >
      {(active) => (
        <div aria-hidden className="absolute inset-0 flex">
          {current.map((day, index) => (
            <div
              key={day.date}
              className={`flex flex-1 items-end justify-center gap-0.5 transition-opacity ${active === undefined || active === index ? "" : "opacity-50"}`}
            >
              <span className={`${bar} ${weekColors.previous}`} style={{ height: height(previous[index]) }} />
              <span
                className={`${bar} ${weekColors.current}`}
                style={{ height: height(day), animationDelay: `${index * 40}ms` }}
              />
            </div>
          ))}
        </div>
      )}
    </DayPlot>
  );
}
