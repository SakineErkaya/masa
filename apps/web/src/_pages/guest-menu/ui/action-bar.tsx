import type { Ref } from "react";
import type { ListLine } from "../model/guest-list";
import { Plate } from "./plate";

type ActionBarProps = {
  overview: boolean;
  onToggleOverview: () => void;
  // What the main button does for the dish in front; no onAdd: it can't be added, the label says why
  addLabel: string;
  onAdd?: () => void;
  lines: ListLine[];
  listButton: Ref<HTMLButtonElement>;
  onOpenList: () => void;
};

const sideButton =
  "grid min-h-15 content-center justify-items-center gap-1 rounded-xl text-sm font-semibold focus-visible:outline-3 focus-visible:outline-white";

export function ActionBar({
  overview,
  onToggleOverview,
  addLabel,
  onAdd,
  lines,
  listButton,
  onOpenList,
}: ActionBarProps) {
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <div className="mx-auto grid w-full max-w-140 grid-cols-[4rem_1fr_4rem] items-center gap-2">
      <button type="button" className={sideButton} aria-pressed={overview} onClick={onToggleOverview}>
        {overview ? <WheelIcon /> : <PlatesIcon />}
        {overview ? "Tabla" : "Sofra"}
      </button>

      {overview ? (
        <span />
      ) : (
        <button
          type="button"
          disabled={!onAdd}
          onClick={onAdd}
          className="min-h-15 rounded-full bg-white px-4 text-center text-lg leading-tight font-bold text-foreground outline-offset-3 focus-visible:outline-3 focus-visible:outline-white disabled:bg-white/15 disabled:text-white motion-safe:transition-transform motion-safe:active:scale-96"
        >
          {addLabel}
        </button>
      )}

      <button
        ref={listButton}
        type="button"
        className={sideButton}
        aria-label={count > 0 ? `Listem, ${count} ürün` : "Listem, boş"}
        onClick={onOpenList}
      >
        {/* The last three dishes, stacked like plates */}
        <span className="relative h-8.5 w-12">
          {lines.length === 0 && <span className="absolute inset-0 m-auto size-8 rounded-full border-2 border-white" />}
          {lines.slice(-3).map((line, position, shown) => (
            <span
              key={line.key}
              className="absolute top-0 size-8.5 rounded-full shadow-md"
              style={{ left: shown.length === 1 ? 7 : position * (14 / (shown.length - 1)) }}
            >
              <Plate image={line.dish?.image ?? null} size="small" />
            </span>
          ))}
        </span>
        {count > 0 ? `${count} ürün` : "Listem"}
      </button>
    </div>
  );
}

const icon = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  className: "size-6.5",
} as const;

// Four plates on a table
const PlatesIcon = () => (
  <svg {...icon} aria-hidden>
    {[7, 17].flatMap((x) => [7, 17].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" />))}
  </svg>
);

// The one plate in front
const WheelIcon = () => (
  <svg {...icon} aria-hidden>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
  </svg>
);
