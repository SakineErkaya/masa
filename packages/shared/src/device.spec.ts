import { describe, expect, it } from "vitest";
import { pairingCodeSchema } from "./device.js";

describe("pairing code", () => {
  it("accepts the code as read off the screen, with spaces or a dash", () => {
    expect(pairingCodeSchema.parse("4821 7730")).toBe("48217730");
    expect(pairingCodeSchema.parse(" 4821-7730 ")).toBe("48217730");
  });

  it("refuses anything but eight digits", () => {
    for (const code of ["4821773", "482177301", "4821773a", ""]) {
      expect(pairingCodeSchema.safeParse(code).success).toBe(false);
    }
  });
});
