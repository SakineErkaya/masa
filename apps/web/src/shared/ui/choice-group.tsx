"use client";

import { useId } from "react";
import { SlidingHighlight, useSlidingHighlight } from "./sliding-highlight";

type Option<T> = { value: T; label: string };

// Segmented control built on native radio buttons: arrow keys, focus and screen readers
// work out of the box. Good for 2–5 short options that should all be visible at once.
export function ChoiceGroup<T extends string | number>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  const { containerRef, box } = useSlidingHighlight<HTMLDivElement>(value);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div
        ref={containerRef}
        data-sliding={box && ""}
        className="group/options relative isolate flex w-fit flex-wrap rounded-lg border bg-background p-0.5"
      >
        <SlidingHighlight box={box} className="rounded-md" />
        {options.map((option) => (
          <label
            key={option.value}
            data-current={option.value === value ? "" : undefined}
            className="cursor-pointer rounded-md px-3 py-1 text-sm text-muted-foreground not-data-current:hover:text-foreground data-current:text-primary-foreground data-current:not-group-data-sliding/options:bg-primary motion-safe:transition-colors motion-safe:duration-300 has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
