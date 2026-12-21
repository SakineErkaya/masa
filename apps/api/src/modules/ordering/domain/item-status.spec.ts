import { describe, expect, it } from "vitest";
import { canMove, orderProgress, stampsFor, statesBefore } from "./item-status";

describe("canMove", () => {
  it("goes forward, and the kitchen may skip FIRED", () => {
    expect(canMove("NEW", "FIRED")).toBe(true);
    expect(canMove("FIRED", "READY")).toBe(true);
    expect(canMove("NEW", "READY")).toBe(true);
    expect(canMove("READY", "SERVED")).toBe(true);
    expect(canMove("NEW", "SERVED")).toBe(false);
  });

  it("goes back only from READY to FIRED", () => {
    expect(canMove("READY", "FIRED")).toBe(true);
    expect(canMove("READY", "NEW")).toBe(false);
    expect(canMove("SERVED", "READY")).toBe(false);
    expect(canMove("FIRED", "NEW")).toBe(false);
  });

  it("voids anything that isn't served yet, and nothing comes back from it", () => {
    expect(canMove("NEW", "VOID")).toBe(true);
    expect(canMove("READY", "VOID")).toBe(true);
    expect(canMove("SERVED", "VOID")).toBe(false);
    expect(canMove("VOID", "NEW")).toBe(false);
  });
});

it("statesBefore lists forward moves only", () => {
  expect(statesBefore("READY")).toEqual(["NEW", "FIRED"]);
  expect(statesBefore("FIRED")).toEqual(["NEW"]);
  expect(statesBefore("VOID")).toEqual(["NEW", "FIRED", "READY"]);
  expect(statesBefore("NEW")).toEqual([]);
});

it("stampsFor records when an item got ready or served, and forgets ready on the way back", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  expect(stampsFor("READY", now)).toEqual({ readyAt: now });
  expect(stampsFor("FIRED", now)).toEqual({ readyAt: null });
  expect(stampsFor("SERVED", now)).toEqual({ servedAt: now });
  expect(stampsFor("VOID", now)).toEqual({});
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
