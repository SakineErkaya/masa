import { describe, expect, it } from "vitest";
import type { FullMenuItem, MenuCategory } from "@/entities/menu";
import { countActive, filterRows, filtersFromLink, noFilters, toRows } from "./filter-items";

function item(name: string, overrides: Partial<FullMenuItem> = {}): FullMenuItem {
  return {
    id: name,
    categoryId: "category",
    name,
    description: "Açıklama",
    priceKurus: 10000,
    vatRate: 10,
    station: "HOT",
    allergens: ["GLUTEN"],
    isAvailable: true,
    position: 0,
    imageUrl: null,
    modifierGroups: [],
    ...overrides,
  };
}

const categories: MenuCategory[] = [
  {
    id: "mains",
    name: "Ana yemekler",
    position: 0,
    items: [item("Köfte"), item("Burger", { description: "Cheddar ile", isAvailable: false })],
  },
  { id: "drinks", name: "İçecekler", position: 1, items: [item("Çay", { station: "BAR", allergens: [] })] },
];
const names = (...args: Parameters<typeof filterRows>) => filterRows(...args).map((row) => row.name);

describe("toRows", () => {
  it("lists one category or the whole menu, with the category's name", () => {
    expect(toRows(categories).map((row) => row.name)).toEqual(["Köfte", "Burger", "Çay"]);
    expect(toRows(categories, "drinks")).toMatchObject([{ name: "Çay", categoryName: "İçecekler" }]);
  });
});

describe("filterRows", () => {
  const rows = toRows(categories);

  it("searches names and descriptions", () => {
    expect(names(rows, noFilters, "cay")).toEqual(["Çay"]);
    expect(names(rows, noFilters, "cheddar")).toEqual(["Burger"]);
  });

  it("combines filters", () => {
    expect(names(rows, { ...noFilters, status: "sold-out" }, "")).toEqual(["Burger"]);
    expect(names(rows, { ...noFilters, status: "on-sale", station: "BAR" }, "")).toEqual(["Çay"]);
    expect(names(rows, { ...noFilters, status: "sold-out", station: "BAR" }, "")).toEqual([]);
  });

  it("tells a missing description from missing allergens", () => {
    expect(names(rows, { ...noFilters, check: "any" }, "")).toEqual(["Çay"]);
    expect(names(rows, { ...noFilters, check: "allergens" }, "")).toEqual(["Çay"]);
    expect(names(rows, { ...noFilters, check: "description" }, "")).toEqual([]);
  });
});

describe("filtersFromLink", () => {
  it("turns the panel's links into filters", () => {
    expect(filtersFromLink({})).toEqual(noFilters);
    expect(filtersFromLink({ durum: "tukendi" })).toEqual({ ...noFilters, status: "sold-out" });
    expect(countActive(filtersFromLink({ kontrol: "eksik" }))).toBe(1);
  });
});
