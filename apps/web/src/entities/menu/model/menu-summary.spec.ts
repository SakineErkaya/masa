import type { MenuItem } from "@repo/shared/menu";
import { describe, expect, it } from "vitest";
import { summarizeItems } from "./menu-summary";

function item(overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: "item",
    categoryId: "category",
    name: "Ürün",
    description: "Açıklama",
    priceKurus: 10000,
    vatRate: 10,
    station: "HOT",
    allergens: ["GLUTEN"],
    isAvailable: true,
    position: 0,
    imageUrl: null,
    ...overrides,
  };
}

describe("summarizeItems", () => {
  it("keeps the average price a whole number of kuruş", () => {
    const items = [10000, 10000, 10001].map((priceKurus) => item({ priceKurus }));
    expect(summarizeItems(items).prices).toEqual({ min: 10000, average: 10000, max: 10001 });
  });

  it("counts items on sale, sold out and per station", () => {
    expect(summarizeItems([item(), item({ isAvailable: false }), item({ station: "BAR" })])).toMatchObject({
      itemCount: 3,
      onSaleCount: 2,
      soldOutCount: 1,
      stations: [
        { station: "HOT", itemCount: 2 },
        { station: "COLD", itemCount: 0 },
        { station: "BAR", itemCount: 1 },
      ],
    });
  });

  it("counts an item missing both description and allergens once", () => {
    const items = [item({ description: null, allergens: [] }), item({ description: null }), item()];
    expect(summarizeItems(items).needsCheckCount).toBe(2);
  });

  it("has no prices for an empty menu", () => {
    expect(summarizeItems([])).toMatchObject({ itemCount: 0, soldOutCount: 0, prices: null });
  });
});
