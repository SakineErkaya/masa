import { describe, expect, it } from "vitest";
import { formatKurus, formatKurusPlain, parseTlToKurus, splitKurus } from "./money.js";

describe("formatKurus", () => {
  it.each([
    [0, "0,00 ₺"],
    [5, "0,05 ₺"],
    [34_990, "349,90 ₺"],
    [123_450, "1.234,50 ₺"],
    [100_000_000, "1.000.000,00 ₺"],
    [-4_500, "-45,00 ₺"],
  ])("%i -> %s", (kurus, text) => {
    expect(formatKurus(kurus)).toBe(text);
  });

  it("refuses fractional kuruş instead of rounding silently", () => {
    expect(() => formatKurusPlain(10.5)).toThrow(RangeError);
  });
});

describe("parseTlToKurus", () => {
  it.each([
    ["349", 34_900],
    ["349,9", 34_990],
    ["349,90", 34_990],
    ["0,05", 5],
    ["1.234,50", 123_450],
    ["1234,5", 123_450],
    ["349.90", 34_990],
    [" 349,90 ₺ ", 34_990],
    ["45 TL", 4_500],
  ])("%j -> %i", (text, kurus) => {
    expect(parseTlToKurus(text)).toBe(kurus);
  });

  // The classic float trap: 0.1 + 0.2 and 19.99 * 100 must still come out exact
  it("is exact where float math is not", () => {
    expect(parseTlToKurus("19,99")).toBe(1_999);
    expect(parseTlToKurus("0,29")).toBe(29);
  });

  it.each(["", "abc", "12,345", "1.23.4", "-5", "1,2,3", "12.3456"])("rejects %j", (text) => {
    expect(parseTlToKurus(text)).toBeNull();
  });

  it("round-trips with formatKurusPlain", () => {
    for (const kurus of [0, 1, 99, 100, 34_990, 123_450, 99_999_999]) {
      expect(parseTlToKurus(formatKurusPlain(kurus))).toBe(kurus);
    }
  });
});

describe("splitKurus", () => {
  it("never loses or invents a kuruş", () => {
    expect(splitKurus(10_000, 3)).toEqual([3_334, 3_333, 3_333]);
    expect(splitKurus(29_500, 3)).toEqual([9_834, 9_833, 9_833]);
    for (const [total, parts] of [[1, 4], [99_999, 7], [0, 2]] as const) {
      expect(splitKurus(total, parts).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it("gives the leftover to the first parts", () => {
    expect(splitKurus(5, 3)).toEqual([2, 2, 1]);
    expect(splitKurus(600, 3)).toEqual([200, 200, 200]);
  });

  it("refuses fractions and impossible splits", () => {
    expect(() => splitKurus(10.5, 2)).toThrow(RangeError);
    expect(() => splitKurus(-100, 2)).toThrow(RangeError);
    expect(() => splitKurus(100, 0)).toThrow(RangeError);
  });
});
