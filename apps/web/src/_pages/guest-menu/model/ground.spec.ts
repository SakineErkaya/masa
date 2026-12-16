import { describe, expect, it } from "vitest";
import { GROUNDS, groundOf } from "./ground";

// WCAG 2 contrast of white text on a #rrggbb color
function contrastWithWhite(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

describe("grounds", () => {
  it.each(GROUNDS)("%s is dark enough for small white text", (color) => {
    expect(contrastWithWhite(color)).toBeGreaterThanOrEqual(7);
  });

  it.each([6, 13, 15, 25])("gives neighbours different colors on a wheel of %i", (count) => {
    for (let item = 0; item < count; item++) {
      expect(groundOf(item, count)).not.toBe(groundOf((item + 1) % count, count));
    }
  });
});
