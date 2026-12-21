import { describe, expect, it } from "vitest";
import { columnLayout, pack, type Packable } from "./columns";

const sizes = { columnHeight: 300, head: 60, contHead: 20, gap: 10 };
const ticket = (id: string, ...heights: number[]): Packable<null> => ({
  id,
  blocks: heights.map((height, i) => ({ key: `${id}-${i}`, height, data: null })),
});
// Columns as "id:lines" strings, "+" marking a continuation
const shape = (columns: ReturnType<typeof pack<null>>) =>
  columns.map((column) => column.map((piece) => `${piece.isContinuation ? "+" : ""}${piece.id}:${piece.blocks.length}`));

describe("pack", () => {
  it("stacks tickets down a column, then moves right", () => {
    expect(shape(pack([ticket("a", 40, 40), ticket("b", 40), ticket("c", 40, 40)], sizes))).toEqual([
      ["a:2", "b:1"],
      ["c:2"],
    ]);
  });

  it("never cuts a ticket that fits a column, even when that leaves room", () => {
    // a takes 150 + gap; b needs 220, which fits a column but not what is left
    expect(shape(pack([ticket("a", 90), ticket("b", 80, 80)], sizes))).toEqual([["a:1"], ["b:2"]]);
  });

  it("continues a ticket longer than a column under a smaller header", () => {
    const long = ticket("long", 80, 80, 80, 80, 80);
    expect(shape(pack([long], sizes))).toEqual([["long:3"], ["+long:2"]]);
  });

  it("starts a long ticket in the current column when its first line fits", () => {
    expect(shape(pack([ticket("a", 40), ticket("long", 80, 80, 80, 80)], sizes))).toEqual([
      ["a:1", "long:1"],
      ["+long:3"],
    ]);
  });

  it("keeps a line taller than a column whole rather than losing it", () => {
    expect(shape(pack([ticket("tall", 400)], sizes))).toEqual([["tall:1"]]);
  });

  it("returns no columns for no tickets", () => {
    expect(pack([], sizes)).toEqual([]);
  });
});

it("columnLayout fits as many columns as allowed and shares the width", () => {
  expect(columnLayout(1000, 272, 12)).toEqual({ count: 3, width: 325 });
  expect(columnLayout(200, 272, 12)).toEqual({ count: 1, width: 200 });
});
