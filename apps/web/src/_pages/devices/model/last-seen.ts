const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// A tablet reports in when it renews its sign-in, about every 15 minutes while the screen is on,
// so anything under that reads as "now"
export const ACTIVE_WITHIN_MS = 20 * MINUTE;

const startOfDay = (ms: number) => {
  const day = new Date(ms);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
};

// "Şimdi açık", "2 sa önce", "Dün", "12 Ara": short enough for a table cell
export function lastSeenLabel(iso: string, nowMs: number): string {
  const seen = new Date(iso).getTime();
  const ago = nowMs - seen;
  if (ago < ACTIVE_WITHIN_MS) return "Şimdi açık";
  if (ago < HOUR) return `${Math.floor(ago / MINUTE)} dk önce`;
  if (seen >= startOfDay(nowMs)) return `${Math.floor(ago / HOUR)} sa önce`;
  if (seen >= startOfDay(nowMs) - 24 * HOUR) return "Dün";
  return new Date(seen).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}

export const isActive = (iso: string, nowMs: number) => nowMs - new Date(iso).getTime() < ACTIVE_WITHIN_MS;
