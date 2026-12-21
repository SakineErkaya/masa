import type { AllDayRow } from "../model/screen";

// "Toplam bekleyen": the same dish across every ticket, so a cook makes five at once.
// Tapping a row lights that dish up on the tickets. Hidden on narrow screens: the tickets come first.
export function AllDayRail({
  rows,
  litKey,
  onLight,
}: {
  rows: AllDayRow[];
  litKey: string | null;
  onLight: (key: string) => void;
}) {
  return (
    <aside aria-labelledby="all-day" className="hidden min-h-0 overflow-y-auto border-l border-kitchen-line px-3 py-4 lg:block">
      <h2 id="all-day" className="px-2 pb-2 text-base font-semibold text-kitchen-muted">
        Toplam bekleyen
      </h2>
      {rows.length === 0 ? (
        <p className="px-2 text-base text-kitchen-muted">Bekleyen ürün yok.</p>
      ) : (
        <ul className="grid gap-1">
          {rows.map((row) => (
            <li key={row.key}>
              <button
                type="button"
                onClick={() => onLight(row.key)}
                aria-pressed={litKey === row.key}
                className="grid min-h-12 w-full grid-cols-[2.25rem_1fr] items-center gap-1 rounded-lg px-2 py-1.5 text-left outline-offset-[-3px] focus-visible:outline-3 focus-visible:outline-white aria-pressed:bg-white aria-pressed:text-kitchen motion-safe:transition-colors"
              >
                <span className="text-xl font-extrabold tabular-nums">{row.portions}</span>
                <span className="grid text-lg leading-tight font-semibold">
                  {row.name}
                  {row.choices.length > 0 && <small className="text-sm opacity-70">{row.choices.join(", ")}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
