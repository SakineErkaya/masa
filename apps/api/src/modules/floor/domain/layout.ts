import { GRID_COLUMNS, GRID_ROWS, type Placement } from "@repo/shared/floor";

export type LayoutProblem =
  | { kind: "DUPLICATE"; id: string }
  | { kind: "OUTSIDE_GRID"; id: string }
  | { kind: "OVERLAP"; ids: [string, string] };

type Box = Pick<Placement, "id" | "x" | "y" | "w" | "h">;

// Two boxes overlap when they overlap on both axes; touching edges is fine
function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// The first thing wrong with one area's plan, or null. Pairwise check: an area holds tens of
// tables, so n² comparisons cost nothing and stay easy to read.
export function layoutProblem(tables: readonly Box[]): LayoutProblem | null {
  const seen = new Set<string>();
  for (const table of tables) {
    if (seen.has(table.id)) return { kind: "DUPLICATE", id: table.id };
    seen.add(table.id);
    if (table.x + table.w > GRID_COLUMNS || table.y + table.h > GRID_ROWS) return { kind: "OUTSIDE_GRID", id: table.id };
  }
  for (const [i, a] of tables.entries()) {
    for (const b of tables.slice(i + 1)) {
      if (overlaps(a, b)) return { kind: "OVERLAP", ids: [a.id, b.id] };
    }
  }
  return null;
}
