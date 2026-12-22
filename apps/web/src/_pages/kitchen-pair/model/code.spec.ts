import { describe, expect, it } from "vitest";
import { formatCode, isComplete } from "./code";

describe("pairing code field", () => {
  it("groups the digits as the panel shows them", () => {
    expect(formatCode("4821")).toBe("4821");
    expect(formatCode("48217")).toBe("4821 7");
    expect(formatCode("48217730")).toBe("4821 7730");
  });

  it("drops anything but digits and stops at eight", () => {
    expect(formatCode("48-21 77a30 99")).toBe("4821 7730");
    expect(isComplete("4821 773")).toBe(false);
    expect(isComplete("4821 7730")).toBe(true);
  });
});
