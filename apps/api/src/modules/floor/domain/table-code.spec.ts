import { describe, expect, it } from "vitest";
import { isTableCode, newTableCode } from "./table-code";

describe("table codes", () => {
  it("are different every time and safe in an address", () => {
    const codes = Array.from({ length: 100 }, newTableCode);
    expect(new Set(codes).size).toBe(100);
    for (const code of codes) {
      expect(isTableCode(code)).toBe(true);
      expect(encodeURIComponent(code)).toBe(code);
    }
  });

  it.each(["", "7", "a".repeat(33), "demo masa 7", "demo\0table"])("rejects %j", (input) => {
    expect(isTableCode(input)).toBe(false);
  });
});
