import { describe, expect, it } from "vitest";
import { onCurrentSeq, onEventSeq, retryDelayMs } from "./sequence";

describe("onEventSeq", () => {
  it("applies the next number", () => {
    expect(onEventSeq(4, 5)).toBe("apply");
  });

  it("skips a number already handled", () => {
    expect(onEventSeq(5, 5)).toBe("skip");
    expect(onEventSeq(5, 3)).toBe("skip");
  });

  it("catches up when one went missing", () => {
    expect(onEventSeq(4, 6)).toBe("catch-up");
  });
});

describe("onCurrentSeq", () => {
  it("is fine when the screen is up to date", () => {
    expect(onCurrentSeq(7, 7)).toBe("ok");
  });

  it("catches up when the screen is behind", () => {
    expect(onCurrentSeq(7, 9)).toBe("catch-up");
  });

  it("resets when the server's log is behind the screen", () => {
    expect(onCurrentSeq(7, 2)).toBe("reset");
  });
});

describe("retryDelayMs", () => {
  const middle = () => 0.5;

  it("doubles from one second up to thirty", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map((attempt) => retryDelayMs(attempt, middle))).toEqual([
      1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000,
    ]);
  });

  it("spreads screens by up to a fifth either way", () => {
    expect(retryDelayMs(0, () => 0)).toBe(800);
    expect(retryDelayMs(0, () => 1)).toBe(1_200);
  });
});
