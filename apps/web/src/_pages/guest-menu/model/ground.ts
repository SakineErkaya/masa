// The page takes a dark color per dish. Neighbours are far apart in hue, so turning the wheel is
// always visible. Every color carries white text at 7:1 or better (checked in the test).
export const GROUNDS = [
  "#833a05",
  "#1d4a56",
  "#6b1f35",
  "#1c4a2c",
  "#4d2460",
  "#654809",
  "#263a5c",
  "#7c2010",
  "#164d55",
  "#5a1a44",
  "#404d10",
  "#57301f",
] as const;

export function groundOf(item: number, count: number): string {
  // On an endless wheel the last dish is next to the first: don't let them match
  const meetsItself = item === count - 1 && item > 0 && item % GROUNDS.length === 0;
  return GROUNDS[(meetsItself ? GROUNDS.length / 2 : item) % GROUNDS.length] ?? GROUNDS[0];
}
