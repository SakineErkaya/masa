import { describe, expect, it } from "vitest";
import { glideDuration, itemAt, nearestIndex, plateIndexes, settleIndex } from "./wheel";

describe("endless wheel (6 dishes or more)", () => {
  it("maps any position back to a dish", () => {
    expect([-1, 0, 15, 31].map((index) => itemAt(index, 15))).toEqual([14, 0, 0, 1]);
  });

  it("turns the shorter way round", () => {
    expect(nearestIndex(0, 14, 15)).toBe(-1);
    expect(nearestIndex(30, 2, 15)).toBe(32);
  });

  it("never shows the same dish twice", () => {
    const items = plateIndexes(0, 6).map((index) => itemAt(index, 6));
    expect(new Set(items).size).toBe(5);
  });
});

describe("short menu", () => {
  it("stops at its first and last plate", () => {
    expect(plateIndexes(0, 3)).toEqual([0, 1, 2]);
    expect(plateIndexes(0, 1)).toEqual([0]);
    expect(settleIndex({ start: 0, heading: 0, position: -0.6, velocity: -8 }, 3)).toBe(0);
    expect(nearestIndex(0, 4, 5)).toBe(4);
  });
});

describe("settleIndex", () => {
  it("moves on after a short, slow drag but ignores a trembling finger", () => {
    expect(settleIndex({ start: 2, heading: 2, position: 2.2, velocity: 0 }, 15)).toBe(3);
    expect(settleIndex({ start: 2, heading: 2, position: 1.8, velocity: 0 }, 15)).toBe(1);
    expect(settleIndex({ start: 2, heading: 2, position: 2.1, velocity: 0 }, 15)).toBe(2);
  });

  it("goes further with a faster swipe, up to a limit", () => {
    expect(settleIndex({ start: 0, heading: 0, position: 0.5, velocity: 10 }, 15)).toBe(3);
    expect(settleIndex({ start: 0, heading: 0, position: 0.5, velocity: 90 }, 15)).toBe(5);
  });
});

describe("settleIndex while the wheel is still gliding", () => {
  it("adds up quick swipes in a row", () => {
    expect(settleIndex({ start: 11.4, heading: 12, position: 11.64, velocity: 2.4 }, 15)).toBe(13);
  });

  it("lets a finger stop the wheel or send it back", () => {
    expect(settleIndex({ start: 11.4, heading: 12, position: 11.4, velocity: 0 }, 15)).toBe(11);
    expect(settleIndex({ start: 11.4, heading: 12, position: 11.1, velocity: -2.4 }, 15)).toBe(11);
  });
});

describe("glideDuration", () => {
  it("matches the finger's speed within comfortable limits", () => {
    expect(glideDuration(1, 8)).toBe(0.5);
    expect(glideDuration(1, 100)).toBe(0.45);
    expect(glideDuration(1, 0)).toBe(0.9);
  });
});
