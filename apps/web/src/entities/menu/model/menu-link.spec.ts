import { describe, expect, it } from "vitest";
import { menuHref, parseMenuLink } from "./menu-link";

describe("menu links", () => {
  it("leaves empty values out of the address", () => {
    expect(menuHref()).toBe("/dashboard/menu");
    expect(menuHref({ durum: "tukendi", kategori: undefined })).toBe("/dashboard/menu?durum=tukendi");
  });

  it("ignores values it does not know, and keeps the rest", () => {
    expect(parseMenuLink({ kategori: "abc", durum: "tukendi", kontrol: ["eksik", "x"], baska: "1" })).toEqual({
      durum: "tukendi",
    });
  });
});
