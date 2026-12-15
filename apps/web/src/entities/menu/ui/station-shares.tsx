import type { summarizeItems } from "../model/menu-summary";
import { StationMark } from "./station-mark";

type Stations = ReturnType<typeof summarizeItems>["stations"];

// How the work is split between kitchen stations. The bar repeats the number next to it,
// so it is hidden from screen readers.
export function StationShares({ stations }: { stations: Stations }) {
  const total = stations.reduce((sum, { itemCount }) => sum + itemCount, 0);
  return (
    <ul className="grid gap-3">
      {stations.map(({ station, itemCount }) => (
        <li key={station} className="grid gap-1.5 text-sm">
          <div className="flex items-center justify-between">
            <StationMark station={station} />
            <span className="tabular-nums">{itemCount} ürün</span>
          </div>
          <div aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full origin-left rounded-full bg-primary motion-safe:animate-fill-x"
              style={{ width: total === 0 ? 0 : `${(itemCount / total) * 100}%`, animationDelay: "200ms" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
