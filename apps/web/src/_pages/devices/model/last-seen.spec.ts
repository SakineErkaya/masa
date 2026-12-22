import { describe, expect, it } from "vitest";
import { lastSeenLabel } from "./last-seen";

describe("last seen", () => {
  // 22 December, 15:00 local time
  const now = new Date(2026, 11, 22, 15, 0).getTime();
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();

  it("calls a tablet renewing its sign-in open, then counts minutes and hours", () => {
    expect(lastSeenLabel(at(22, 14, 50), now)).toBe("Şimdi açık");
    expect(lastSeenLabel(at(22, 14, 25), now)).toBe("35 dk önce");
    expect(lastSeenLabel(at(22, 9, 0), now)).toBe("6 sa önce");
  });

  it("says yesterday, then the date", () => {
    expect(lastSeenLabel(at(21, 23, 0), now)).toBe("Dün");
    expect(lastSeenLabel(at(12, 10, 0), now)).toMatch(/^12 Ara/);
  });
});
