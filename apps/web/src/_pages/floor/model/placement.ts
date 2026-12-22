import { GRID_COLUMNS, GRID_ROWS, MAX_TABLE_CELLS, type FloorTable, type Placement, type TableShape } from "@repo/shared/floor";

export type Box = { x: number; y: number; w: number; h: number };
type Placed = FloorTable & { x: number; y: number };

export const isPlaced = (table: FloorTable): table is Placed => table.x !== null && table.y !== null;

// Two boxes overlap when they overlap on both axes; touching edges is fine (same rule as the API)
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export const insideGrid = ({ x, y, w, h }: Box) =>
  x >= 0 && y >= 0 && w >= 1 && h >= 1 && w <= MAX_TABLE_CELLS && h <= MAX_TABLE_CELLS && x + w <= GRID_COLUMNS && y + h <= GRID_ROWS;

// Can this table stand here, among the other tables of the area?
export function fits(id: string, box: Box, others: readonly FloorTable[]): boolean {
  return insideGrid(box) && others.every((other) => other.id === id || !isPlaced(other) || !overlaps(box, other));
}

// Keeps a box of this size on the grid
export function clampToGrid(box: Box): Box {
  const w = Math.min(Math.max(box.w, 1), MAX_TABLE_CELLS);
  const h = Math.min(Math.max(box.h, 1), MAX_TABLE_CELLS);
  return {
    x: Math.min(Math.max(box.x, 0), GRID_COLUMNS - w),
    y: Math.min(Math.max(box.y, 0), GRID_ROWS - h),
    w,
    h,
  };
}

// The free spot nearest to the wanted one, so a tap or a drop on a taken cell still lands
// somewhere sensible. Null when the area is full for a table this size.
export function nearestFit(id: string, wanted: Box, others: readonly FloorTable[]): Box | null {
  const start = clampToGrid(wanted);
  if (fits(id, start, others)) return start;
  let best: (Box & { distance: number }) | null = null;
  for (let y = 0; y + start.h <= GRID_ROWS; y++) {
    for (let x = 0; x + start.w <= GRID_COLUMNS; x++) {
      const box = { ...start, x, y };
      if (!fits(id, box, others)) continue;
      const distance = (x - start.x) ** 2 + (y - start.y) ** 2;
      if (!best || distance < best.distance) best = { ...box, distance };
    }
  }
  return best && { x: best.x, y: best.y, w: best.w, h: best.h };
}

// The cell under a point, as a box of this size centred on it
export function boxAround(cell: { x: number; y: number }, size: { w: number; h: number }): Box {
  // Only the size: a table passed as `size` must not bring its own x and y
  const { w, h } = size;
  return clampToGrid({ x: cell.x - Math.floor(w / 2), y: cell.y - Math.floor(h / 2), w, h });
}

// What the API's layout endpoint wants: the whole plan of one area
export function layoutOf(tables: readonly FloorTable[], areaId: string): Placement[] {
  return tables
    .filter((table): table is Placed => table.areaId === areaId && isPlaced(table))
    .map(({ id, x, y, w, h, shape }) => ({ id, x, y, w, h, shape }));
}

// Ready-made sizes: one tap sets shape, size and seats together
export const PRESETS: readonly { label: string; shape: TableShape; w: number; h: number; seats: number }[] = [
  { label: "2'lik yuvarlak", shape: "ROUND", w: 2, h: 2, seats: 2 },
  { label: "4'lük yuvarlak", shape: "ROUND", w: 2, h: 2, seats: 4 },
  { label: "4'lük kare", shape: "RECT", w: 2, h: 2, seats: 4 },
  { label: "6'lık uzun", shape: "RECT", w: 3, h: 2, seats: 6 },
  { label: "8'lik uzun", shape: "RECT", w: 4, h: 2, seats: 8 },
  { label: "10'luk uzun", shape: "RECT", w: 6, h: 2, seats: 10 },
];
export const SEAT_CHOICES = [1, 2, 3, 4, 5, 6, 8, 10, 12] as const;
