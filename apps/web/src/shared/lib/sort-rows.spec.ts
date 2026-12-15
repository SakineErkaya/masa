import { describe, expect, it } from "vitest";
import { sortRows } from "./sort-rows";

describe("sortRows", () => {
  it("sorts names by the Turkish alphabet", () => {
    expect(sortRows(["Çorba", "Dolma", "Cacık", "İrmik", "Ispanak"], (name) => name, "asc")).toEqual([
      "Cacık",
      "Çorba",
      "Dolma",
      "Ispanak",
      "İrmik",
    ]);
  });

  it("sorts numbers as numbers, in both directions", () => {
    expect(sortRows([900, 14000, 2000], (price) => price, "asc")).toEqual([900, 2000, 14000]);
    expect(sortRows([900, 14000, 2000], (price) => price, "desc")).toEqual([14000, 2000, 900]);
  });

  it("leaves the original array alone", () => {
    const rows = [2, 1];
    sortRows(rows, (n) => n, "asc");
    expect(rows).toEqual([2, 1]);
  });
});
