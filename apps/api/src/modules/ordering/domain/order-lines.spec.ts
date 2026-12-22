import { describe, expect, it } from "vitest";
import { buildOrder, cleanNote, type OrderableItem } from "./order-lines";

const burger: OrderableItem = {
  id: "burger",
  name: "Burger",
  priceKurus: 32_000,
  vatRate: 10,
  station: "HOT",
  isAvailable: true,
  modifierGroups: [
    {
      minSelect: 1,
      maxSelect: 1,
      modifiers: [
        { id: "medium", name: "Orta", priceDeltaKurus: 0, isAvailable: true },
        { id: "well", name: "İyi pişmiş", priceDeltaKurus: 0, isAvailable: false },
      ],
    },
    {
      minSelect: 0,
      maxSelect: 2,
      modifiers: [
        { id: "cheese", name: "Cheddar", priceDeltaKurus: 3_500, isAvailable: true },
        { id: "egg", name: "Yumurta", priceDeltaKurus: 2_000, isAvailable: true },
        { id: "onion", name: "Soğan", priceDeltaKurus: 1_000, isAvailable: true },
      ],
    },
  ],
};
const ayran: OrderableItem = {
  id: "ayran",
  name: "Ayran",
  priceKurus: 4_000,
  vatRate: 10,
  station: "BAR",
  isAvailable: true,
  modifierGroups: [],
};
const menu = [burger, ayran];
const line = (itemId: string, modifierIds: string[] = [], quantity = 1) => ({ itemId, modifierIds, quantity });
const problemOf = (...args: Parameters<typeof line>) => {
  const order = buildOrder([line(...args)], menu);
  return order.ok ? null : order.problems[0]?.problem;
};

describe("buildOrder", () => {
  it("copies names and prices from the menu and adds up whole kuruş", () => {
    const order = buildOrder([line("burger", ["egg", "medium", "cheese"], 2), line("ayran")], menu);
    expect(order).toMatchObject({ ok: true, totalKurus: 79_000 });
    if (!order.ok) return;
    expect(order.lines[0]).toEqual({
      menuItemId: "burger",
      name: "Burger",
      unitPriceKurus: 37_500,
      vatRate: 10,
      station: "HOT",
      quantity: 2,
      // Menu order, not the order they were tapped in
      modifiers: [
        { id: "medium", name: "Orta", priceDeltaKurus: 0 },
        { id: "cheese", name: "Cheddar", priceDeltaKurus: 3_500 },
        { id: "egg", name: "Yumurta", priceDeltaKurus: 2_000 },
      ],
      note: null,
    });
  });

  it("carries the guest's note without touching the price", () => {
    const order = buildOrder([{ ...line("ayran"), note: " buzsuz\n" }], menu);
    expect(order).toMatchObject({ ok: true, lines: [{ note: "buzsuz" }] });
    const plain = buildOrder([line("ayran")], menu);
    expect(order.ok && plain.ok && order.totalKurus === plain.totalKurus).toBe(true);
  });

  it("refuses items that are gone or sold out", () => {
    expect(problemOf("pizza")).toBe("NOT_ON_MENU");
    expect(buildOrder([line("ayran")], [{ ...ayran, isAvailable: false }])).toEqual({
      ok: false,
      problems: [{ line: 0, problem: "SOLD_OUT" }],
    });
  });

  it("refuses choices the guest's screen would not allow", () => {
    expect(problemOf("burger")).toBe("CHOICES_INVALID"); // required group unanswered
    expect(problemOf("burger", ["medium", "well"])).toBe("CHOICES_INVALID"); // two in a pick-one group
    expect(problemOf("burger", ["well"])).toBe("CHOICES_INVALID"); // sold out choice
    expect(problemOf("burger", ["medium", "cheese", "egg", "onion"])).toBe("CHOICES_INVALID"); // over the limit
    expect(problemOf("burger", ["medium", "cheese", "cheese"])).toBe("CHOICES_INVALID"); // repeated
    expect(problemOf("ayran", ["cheese"])).toBe("CHOICES_INVALID"); // another item's choice
  });

  it("refuses the whole order and names every bad line", () => {
    expect(buildOrder([line("pizza"), line("ayran"), line("burger")], menu)).toEqual({
      ok: false,
      problems: [
        { line: 0, problem: "NOT_ON_MENU" },
        { line: 2, problem: "CHOICES_INVALID" },
      ],
    });
  });
});

describe("cleanNote", () => {
  it("keeps the words on one line", () => {
    expect(cleanNote("  soğansız\n\nsos   ayrı\t ")).toBe("soğansız sos ayrı");
  });
  it("drops invisible and direction-changing characters", () => {
    expect(cleanNote("acı​‮sız")).toBe("acı sız");
  });
  it("leaves no note when nothing is left", () => {
    expect(cleanNote(undefined)).toBeNull();
    expect(cleanNote(" \n​ ")).toBeNull();
  });
});
