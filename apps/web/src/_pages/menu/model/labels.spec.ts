import { describe, expect, it } from "vitest";
import { allergenNames } from "./labels";

describe("allergenNames", () => {
  it("lists allergens in the official order, not the stored one", () => {
    expect(allergenNames(["MOLLUSCS", "MILK", "GLUTEN"])).toBe("Gluten, Süt, Yumuşakçalar");
  });
});
