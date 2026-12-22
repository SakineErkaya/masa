import { describe, expect, it } from "vitest";
import { layoutProblem } from "./layout";

const box = (id: string, x: number, y: number, w = 2, h = 2) => ({ id, x, y, w, h });

describe("layoutProblem", () => {
  it("accepts an empty plan and tables that only touch", () => {
    expect(layoutProblem([])).toBeNull();
    expect(layoutProblem([box("a", 0, 0), box("b", 2, 0), box("c", 0, 2)])).toBeNull();
  });

  it("finds overlapping tables, including one inside another", () => {
    expect(layoutProblem([box("a", 0, 0), box("b", 1, 1)])).toEqual({ kind: "OVERLAP", ids: ["a", "b"] });
    expect(layoutProblem([box("big", 0, 0, 6, 6), box("small", 2, 2, 1, 1)])).toEqual({
      kind: "OVERLAP",
      ids: ["big", "small"],
    });
  });

  it("keeps tables inside the grid (24 × 16)", () => {
    expect(layoutProblem([box("edge", 22, 14)])).toBeNull();
    expect(layoutProblem([box("right", 23, 0)])).toEqual({ kind: "OUTSIDE_GRID", id: "right" });
    expect(layoutProblem([box("bottom", 0, 15)])).toEqual({ kind: "OUTSIDE_GRID", id: "bottom" });
  });

  it("refuses the same table twice", () => {
    expect(layoutProblem([box("a", 0, 0), box("a", 4, 4)])).toEqual({ kind: "DUPLICATE", id: "a" });
  });
});
