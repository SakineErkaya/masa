// The server numbers a restaurant's events 1, 2, 3... without gaps. These decide what a screen
// does with a number, given the last one it has handled.

// An event arrived
export function onEventSeq(last: number, seq: number): "apply" | "skip" | "catch-up" {
  if (seq === last + 1) return "apply";
  // Already handled: it came both from the missed-events list and live
  if (seq <= last) return "skip";
  // Something in between never arrived
  return "catch-up";
}

// The server said where its log stands ("hello" on connecting, "seq" every 30 seconds)
export function onCurrentSeq(last: number, current: number): "ok" | "catch-up" | "reset" {
  if (current === last) return "ok";
  if (current > last) return "catch-up";
  // The server knows less than the screen: its log was reset, nothing to catch up from
  return "reset";
}

// Wait before the next connection attempt: 1, 2, 4... seconds, at most 30, a little random so
// that screens cut off together don't all come back at the same moment
export function retryDelayMs(attempt: number, random = Math.random): number {
  const base = Math.min(30_000, 1_000 * 2 ** attempt);
  return Math.round(base * (0.8 + 0.4 * random()));
}
