"use client";

import { cn } from "@repo/ui/lib/utils";
import { useEffect, useRef, type ReactNode } from "react";

type ScrollRowProps = { label?: string; className?: string; children: ReactNode };

// A row that scrolls sideways and keeps its current button (aria-current) in the middle
export function ScrollRow({ label, className, children }: ScrollRowProps) {
  const row = useRef<HTMLDivElement>(null);

  // After every render: the current button may have changed. Scrolls only this row
  // (scrollIntoView could also move the page).
  useEffect(() => {
    const element = row.current;
    const active = element?.querySelector<HTMLElement>("[aria-current]");
    if (!element || !active) return;
    element.scrollTo({ left: active.offsetLeft - (element.clientWidth - active.offsetWidth) / 2 });
  });

  return (
    <div
      ref={row}
      role={label ? "group" : undefined}
      aria-label={label}
      // Auto margins center a short row; unlike justify-center they don't cut off a long one
      className={cn(
        "relative flex overflow-x-auto [scrollbar-width:none] *:first:ml-auto *:last:mr-auto motion-safe:scroll-smooth",
        className,
      )}
    >
      {children}
    </div>
  );
}
