import { describe, expect, it } from "vitest";
import { createModifierGroupSchema, setItemModifierGroupsSchema, updateModifierGroupSchema } from "./menu.js";

describe("createModifierGroupSchema", () => {
  it("defaults to an optional single choice", () => {
    expect(createModifierGroupSchema.parse({ name: "Sos" })).toEqual({ name: "Sos", minSelect: 0, maxSelect: 1 });
  });

  it("rejects a range where max is below min, on maxSelect", () => {
    const result = createModifierGroupSchema.safeParse({ name: "Ekstralar", minSelect: 3, maxSelect: 2 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["maxSelect"]);
  });

  it("rejects a group that allows no choice at all", () => {
    expect(createModifierGroupSchema.safeParse({ name: "Boş", maxSelect: 0 }).success).toBe(false);
  });
});

describe("updateModifierGroupSchema", () => {
  it("does not fill in defaults for missing fields", () => {
    expect(updateModifierGroupSchema.parse({ name: "Yeni ad" })).toEqual({ name: "Yeni ad" });
  });
});

describe("setItemModifierGroupsSchema", () => {
  it("drops repeated ids and keeps the first order", () => {
    const a = "0193d1f0-0000-7000-8000-000000000001";
    const b = "0193d1f0-0000-7000-8000-000000000002";
    expect(setItemModifierGroupsSchema.parse({ groupIds: [b, a, b] })).toEqual({ groupIds: [b, a] });
  });
});
