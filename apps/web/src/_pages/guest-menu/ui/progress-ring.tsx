import type { CSSProperties } from "react";

// A circle drawn as far as the order has come. Decorative: the words next to it say the same.
export function ProgressRing({ progress, thickness, className }: { progress: number; thickness: number; className?: string }) {
  const circle = { cx: 17, cy: 17, r: 15, pathLength: 100 };
  return (
    <svg
      viewBox="0 0 34 34"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth={thickness}
      className={className}
      style={{ rotate: "-90deg" } satisfies CSSProperties}
    >
      <circle {...circle} opacity={0.26} />
      <circle
        {...circle}
        strokeDasharray={100}
        strokeDashoffset={100 - progress}
        // A dash of length 0 would still leave a speck
        opacity={progress > 0 ? 1 : 0}
        className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000"
      />
    </svg>
  );
}
