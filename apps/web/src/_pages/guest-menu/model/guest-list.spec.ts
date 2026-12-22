import { MAX_LINE_QUANTITY } from "@repo/shared/ordering";
import { describe, expect, it } from "vitest";
import { groupHint, toggleChoice, unansweredGroup, unitPrice, whyUnavailable, type ChoiceGroup } from "./choices";
import type { Dish } from "./dish";
import { addLine, lineKey, readList, savedListSchema, setNote, setQuantity, type SavedLine } from "./guest-list";

const modifier = (id: string, priceDeltaKurus = 0, isAvailable = true) => ({
  id,
  name: id,
  priceDeltaKurus,
  isAvailable,
});
const doneness: ChoiceGroup = {
  id: "doneness",
  name: "Pişme derecesi",
  minSelect: 1,
  maxSelect: 1,
  modifiers: [modifier("orta"), modifier("iyi")],
};
const extras: ChoiceGroup = {
  id: "extras",
  name: "Ekstralar",
  minSelect: 0,
  maxSelect: 2,
  modifiers: [modifier("cheddar", 2_500), modifier("jalapeno", 1_500), modifier("kofte", 12_000)],
};
const burger = (overrides: Partial<Dish> = {}): Dish => ({
  id: "burger",
  categoryId: "main",
  name: "Burger",
  description: null,
  priceKurus: 34_900,
  allergens: [],
  isAvailable: true,
  image: null,
  modifierGroups: [doneness, extras],
  ...overrides,
});
const line = (overrides: Partial<SavedLine> = {}): SavedLine => ({
  itemId: "burger",
  name: "Burger",
  modifierIds: ["orta", "cheddar"],
  quantity: 1,
  ...overrides,
});

describe("choices", () => {
  it("replaces the answer of a single choice and keeps a required one", () => {
    expect(toggleChoice(doneness, ["cheddar", "orta"], "iyi")).toEqual(["cheddar", "iyi"]);
    expect(toggleChoice(doneness, ["iyi"], "iyi")).toEqual(["iyi"]);
    expect(toggleChoice({ ...doneness, minSelect: 0 }, ["iyi"], "iyi")).toEqual([]);
  });

  it("stops at the maximum", () => {
    expect(toggleChoice(extras, ["cheddar", "jalapeno"], "kofte")).toEqual(["cheddar", "jalapeno"]);
    expect(toggleChoice(extras, ["cheddar", "jalapeno"], "cheddar")).toEqual(["jalapeno"]);
  });

  it("asks for the required group and adds up the price", () => {
    expect(unansweredGroup(burger(), ["cheddar"])?.id).toBe("doneness");
    expect(unansweredGroup(burger(), ["orta"])).toBeUndefined();
    expect(unitPrice(burger(), ["orta", "cheddar", "jalapeno"])).toBe(38_900);
  });

  it("says why a dish can't be added, also when a required group ran out", () => {
    expect(whyUnavailable(burger())).toBeNull();
    expect(whyUnavailable(burger({ isAvailable: false }))).toBe("Bugün tükendi");
    const ranOut = { ...doneness, modifiers: [modifier("orta", 0, false)] };
    expect(whyUnavailable(burger({ modifierGroups: [ranOut] }))).toBe("Pişme derecesi: seçenek kalmadı");
  });

  it("describes the range", () => {
    expect(groupHint(doneness)).toBe("Birini seçin");
    expect(groupHint(extras)).toBe("İsteğe bağlı, en fazla 2");
    expect(groupHint({ ...extras, minSelect: 2, maxSelect: 4 })).toBe("2-4 seçim yapın");
  });
});

describe("saved list", () => {
  it("joins equal lines, whatever order the choices were tapped in", () => {
    const lines = addLine([line()], line({ modifierIds: ["cheddar", "orta"], quantity: 2 }));
    expect(lines).toEqual([line({ quantity: 3 })]);
    expect(addLine(lines, line({ modifierIds: ["iyi"] }))).toHaveLength(2);
    expect(addLine(lines, line({ quantity: MAX_LINE_QUANTITY }))[0]?.quantity).toBe(MAX_LINE_QUANTITY);
  });

  it("keeps a noted line apart, and joins it again when the notes match", () => {
    const plain = line();
    const noted = setNote([plain, line({ quantity: 2 })], lineKey(plain), "  soğansız \n lütfen ");
    expect(noted).toEqual([line({ quantity: 3, note: "soğansız lütfen" })]);
    const two = addLine(noted, line());
    expect(two.map((l) => l.note)).toEqual(["soğansız lütfen", undefined]);
    // Same words: one line of four
    expect(setNote(two, lineKey(line()), "soğansız lütfen")).toEqual([line({ quantity: 4, note: "soğansız lütfen" })]);
    // Emptied: back to a plain line
    expect(setNote(noted, lineKey(noted[0] ?? line()), "   ")).toEqual([line({ quantity: 3 })]);
  });

  it("reads lists saved before notes", () => {
    expect(savedListSchema.parse({ savedAt: 1, lines: [{ itemId: "a", name: "A", modifierIds: [], quantity: 1 }] }).lines[0]?.note).toBeUndefined();
  });

  it("removes a line at zero", () => {
    expect(setQuantity([line()], lineKey(line()), 0)).toEqual([]);
  });

  it("takes prices from the menu as it is now", () => {
    const [read] = readList([line({ quantity: 2 })], [burger({ priceKurus: 40_000 })]);
    expect(read).toMatchObject({ totalKurus: 85_000, choices: ["orta", "cheddar"], problem: null });
  });

  it("keeps lines that can no longer be ordered, without charging for them", () => {
    expect(readList([line()], [])[0]).toMatchObject({ name: "Burger", totalKurus: 0, problem: "Artık menüde yok" });
    expect(readList([line()], [burger({ isAvailable: false })])[0]).toMatchObject({
      totalKurus: 0,
      problem: "Bugün tükendi",
    });
    const withoutCheddar = { ...extras, modifiers: [modifier("jalapeno")] };
    expect(readList([line()], [burger({ modifierGroups: [doneness, withoutCheddar] })])[0]?.problem).toBe(
      "Seçenekleri değişti, yeniden ekleyin",
    );
  });
});
