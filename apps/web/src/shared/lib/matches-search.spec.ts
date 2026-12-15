import { describe, expect, it } from "vitest";
import { matchesSearch } from "./matches-search";

describe("matchesSearch", () => {
  it.each([
    ["Çıtır kalamar", "citir"],
    ["Izgara köfte", "IZGARA"],
    ["İrmik helvası", "irmik"],
    ["Türk kahvesi", "  kahve "],
    ["Ayran", ""],
  ])("finds %s with %j", (text, search) => expect(matchesSearch(text, search)).toBe(true));

  it("does not find other words", () => expect(matchesSearch("Ayran", "çay")).toBe(false));
});
