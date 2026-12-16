// The turntable's math, without DOM or GSAP. Positions count dishes: 0 is the first dish in front,
// 1.5 is halfway between the second and third. On an endless wheel positions keep growing past the
// last dish (and below 0); itemAt() maps them back to the menu.

// The plate in front plus two on each side must all be different dishes
const MIN_ENDLESS = 6;
// One swipe never skips more than this, however hard it is
const MAX_SWIPE = 5;

export const isEndless = (count: number) => count >= MIN_ENDLESS;

export const itemAt = (index: number, count: number) => ((index % count) + count) % count;

// A short menu has a first and a last plate; an endless one has no edges
export function clampToWheel(position: number, count: number): number {
  return isEndless(count) ? position : Math.min(Math.max(position, 0), count - 1);
}

// The plates worth having in the page: the one in front and two on each side
export function plateIndexes(current: number, count: number): number[] {
  return [-2, -1, 0, 1, 2].map((step) => current + step).filter((index) => clampToWheel(index, count) === index);
}

// Where to turn for a dish: the shorter way round
export function nearestIndex(from: number, item: number, count: number): number {
  if (!isEndless(count)) return item;
  const ahead = itemAt(item - from, count);
  return from + (ahead > count / 2 ? ahead - count : ahead);
}

type Release = {
  // Where the finger went down, and where the wheel was heading at that moment
  start: number;
  heading: number;
  position: number;
  // Dishes per second
  velocity: number;
};

// The dish a released wheel stops at.
export function settleIndex({ start, heading, position, velocity }: Release, count: number): number {
  let index = Math.round(position + velocity * 0.22);
  const moved = position - start;
  // From rest, a short, slow drag still means "next", not "back to where I was"
  if (start === heading && index === start && Math.abs(moved) > 0.16) index += Math.sign(moved);
  // Quick swipes in a row add up: the second one starts before the wheel reached its dish,
  // and must go past that dish, not just finish the first swipe
  const direction = Math.sign(velocity);
  if (Math.abs(velocity) > 1 && Math.sign(moved) === direction && (index - heading) * direction < 1) {
    index = heading + direction;
  }
  return clampToWheel(Math.min(Math.max(index, Math.round(start) - MAX_SWIPE), Math.round(start) + MAX_SWIPE), count);
}

// How long the glide takes, in seconds. A power3.out tween starts at 4 * distance / duration, so
// this duration makes it start at the speed the finger left with: no jerk on release.
export function glideDuration(distance: number, velocity: number): number {
  const matched = velocity === 0 ? Infinity : Math.abs((4 * distance) / velocity);
  return Math.min(Math.max(matched, 0.45), 0.9);
}
