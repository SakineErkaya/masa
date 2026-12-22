import type { TableShape } from "@repo/shared/floor";

// One chair drawn around a table. Square tables: on a side (0 top, 1 right, 2 bottom, 3 left)
// at a fraction of its length. Round tables: at an angle, in turns from the top, clockwise.
export type Chair = { side: 0 | 1 | 2 | 3; at: number } | { turn: number };

type Table = { shape: TableShape; w: number; h: number; seats: number };

// Seats are shared out over the four sides by their length, largest remainder first: a long
// table gets its chairs along the long sides, a square one gets one per side. Ties go to the
// earlier side, so the same table always looks the same.
export function chairsOf({ shape, w, h, seats }: Table): Chair[] {
  if (shape === "ROUND") return Array.from({ length: seats }, (_, i) => ({ turn: i / seats }));

  const sides = [w, h, w, h];
  const perimeter = 2 * (w + h);
  const exact = sides.map((length) => (length / perimeter) * seats);
  const counts = exact.map(Math.floor);
  const order = exact
    .map((value, side) => ({ side, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest || a.side - b.side);
  let left = seats - counts.reduce((sum, n) => sum + n, 0);
  for (const { side } of order) {
    if (left === 0) break;
    counts[side] = (counts[side] ?? 0) + 1;
    left--;
  }

  return counts.flatMap((count, side) =>
    Array.from({ length: count }, (_, k) => ({ side: side as 0 | 1 | 2 | 3, at: (k + 1) / (count + 1) })),
  );
}
