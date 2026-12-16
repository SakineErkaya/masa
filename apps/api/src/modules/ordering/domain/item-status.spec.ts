import { describe, expect, it } from "vitest";
import { canMove, orderProgress, statesBefore } from "./item-status";

describe("canMove", () => {
  it("goes forward one step at a time", () => {
    expect(canMove("NEW", "FIRED")).toBe(true);
    expect(canMove("FIRED", "READY")).toBe(true);
    expect(canMove("READY", "SERVED")).toBe(true);
    expect(canMove("NEW", "READY")).toBe(false);
    expect(canMove("READY", "FIRED")).toBe(false);
  });

  it("voids anything that isn't served yet, and nothing comes back from it", () => {
    expect(canMove("NEW", "VOID")).toBe(true);
    expect(canMove("READY", "VOID")).toBe(true);
    expect(canMove("SERVED", "VOID")).toBe(false);
    expect(canMove("VOID", "NEW")).toBe(false);
  });
});

it("statesBefore lists where an item may come from", () => {
  expect(statesBefore("READY")).toEqual(["FIRED"]);
  expect(statesBefore("VOID")).toEqual(["NEW", "FIRED", "READY"]);
  expect(statesBefore("NEW")).toEqual([]);
});

describe("orderProgress", () => {
  it("follows the items", () => {
    expect(orderProgress(["NEW", "NEW"])).toBe("RECEIVED");
    expect(orderProgress(["NEW", "FIRED"])).toBe("PREPARING");
    expect(orderProgress(["READY", "FIRED"])).toBe("PREPARING");
    expect(orderProgress(["READY", "SERVED"])).toBe("READY");
    expect(orderProgress(["SERVED", "SERVED"])).toBe("SERVED");
  });

  it("is still preparing when one plate is out and another hasn't started", () => {
    expect(orderProgress(["SERVED", "NEW"])).toBe("PREPARING");
  });

  it("ignores voided items unless nothing else is left", () => {
    expect(orderProgress(["VOID", "SERVED"])).toBe("SERVED");
    expect(orderProgress(["VOID"])).toBe("CANCELLED");
  });
});
