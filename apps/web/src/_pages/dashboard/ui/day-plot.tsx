"use client";

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

// The shared part of both sales charts: value axis, grid, day labels, and the tooltip for one day.
// Every day owns an equal band, so finding the day under the pointer is one division and
// positions are percentages: the chart fits any width without measuring.
export function DayPlot({
  label,
  dayCount,
  ticks,
  formatTick,
  dayLabel,
  tooltip,
  children,
}: {
  label: string;
  dayCount: number;
  ticks: number[];
  formatTick: (value: number) => string;
  // Empty for days that get no label
  dayLabel: (index: number) => string | undefined;
  tooltip: (index: number) => ReactNode;
  children: (active: number | undefined) => ReactNode;
}) {
  const [active, setActive] = useState<number>();
  const center = (index: number) => ((index + 0.5) / dayCount) * 100;
  const days = Array.from({ length: dayCount }, (_, index) => index);

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * dayCount);
    setActive(Math.min(dayCount - 1, Math.max(0, index)));
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") return setActive(undefined);
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setActive((current) => Math.min(dayCount - 1, Math.max(0, (current ?? dayCount - 1) + step)));
  }

  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3 text-xs text-muted-foreground">
      <div aria-hidden className="flex h-48 flex-col-reverse justify-between text-right tabular-nums">
        {ticks.map((tick) => (
          <span key={tick} className="flex h-0 items-center justify-end whitespace-nowrap">
            {formatTick(tick)}
          </span>
        ))}
      </div>

      <div
        role="group"
        tabIndex={0}
        aria-label={`${label}. Günler arasında sağ ve sol ok tuşlarıyla gez.`}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        // A day chosen with the keyboard stays, even if the mouse happens to pass over
        onPointerLeave={(event) => !event.currentTarget.matches(":focus-visible") && setActive(undefined)}
        onFocus={(event) => event.currentTarget.matches(":focus-visible") && setActive(dayCount - 1)}
        onBlur={() => setActive(undefined)}
        onKeyDown={onKeyDown}
        className="relative h-48 touch-pan-y rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div aria-hidden className="absolute inset-0 flex flex-col justify-between">
          {ticks.map((tick) => (
            <span key={tick} className="h-px bg-border/70" />
          ))}
        </div>
        {children(active)}
        {active !== undefined && (
          <div
            aria-live="polite"
            className="pointer-events-none absolute bottom-full z-10 mb-1 grid gap-1 rounded-lg border bg-popover px-3 py-2 whitespace-nowrap text-popover-foreground shadow-md"
            // Above the plot, so it never hides the day it describes. Slides from left- to right-aligned along the chart, so it never leaves the plot
            style={{ left: `${center(active)}%`, translate: `${-center(active)}% 0` }}
          >
            {tooltip(active)}
          </div>
        )}
      </div>

      <div aria-hidden className="relative col-start-2 mt-2 h-4">
        {days.map((index) => (
          <span
            key={index}
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${center(index)}%` }}
          >
            {dayLabel(index)}
          </span>
        ))}
      </div>
    </div>
  );
}
