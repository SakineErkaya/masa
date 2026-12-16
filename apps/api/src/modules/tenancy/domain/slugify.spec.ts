import { describe, expect, it } from "vitest";
import { isSlug, slugify, withRandomSuffix } from "./slugify";

describe("slugify", () => {
  it("transliterates Turkish letters, including dotless and dotted i", () => {
    expect(slugify("Lezzet Durağı")).toBe("lezzet-duragi");
    expect(slugify("ŞIK İÇ ÖĞÜN")).toBe("sik-ic-ogun");
  });

  it("strips other accents and collapses symbols into single dashes", () => {
    expect(slugify("  Café & Bistro!!  ")).toBe("cafe-bistro");
  });

  it("never starts or ends with a dash, even after truncation", () => {
    const slug = slugify(`${"a".repeat(49)} b`);
    expect(slug.length).toBeLessThanOrEqual(50);
    expect(slug).not.toMatch(/^-|-$/);
  });

  it("falls back when nothing usable is left", () => {
    expect(slugify("🍕🍕")).toBe("restaurant");
  });
});

describe("withRandomSuffix", () => {
  it("appends a 4-char suffix and stays within 50 chars", () => {
    const slug = withRandomSuffix("x".repeat(50));
    expect(slug).toMatch(/^x{45}-[a-z0-9]{4}$/);
  });
});

describe("isSlug", () => {
  it("accepts everything the functions above produce", () => {
    expect(isSlug(slugify("Lezzet Durağı"))).toBe(true);
    // Cut right after the dash: "aaa...a--k3x9"
    const cutAtDash = withRandomSuffix(`${"a".repeat(44)}-bbbb`);
    expect(cutAtDash).toContain("--");
    expect(isSlug(cutAtDash)).toBe(true);
  });

  it.each(["", "Demo", "a b", "a/b", "a\0b", "a".repeat(51)])("rejects %j", (input) => {
    expect(isSlug(input)).toBe(false);
  });
});
