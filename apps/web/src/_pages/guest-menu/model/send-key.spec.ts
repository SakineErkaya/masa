import { describe, expect, it } from "vitest";
import { z } from "zod";
import { randomUUID, sendKeyFor } from "./send-key";

const NOW = 1_000_000;
const soup = { itemId: "soup", name: "Çorba", modifierIds: [], quantity: 2 };
const tea = { itemId: "tea", name: "Çay", modifierIds: [], quantity: 1 };

describe("sendKeyFor", () => {
  const first = sendKeyFor(null, [soup, tea], NOW, randomUUID);

  it("keeps the key while the list stays the same", () => {
    expect(sendKeyFor(first.toSave, [soup, tea], NOW, randomUUID).key).toBe(first.key);
    expect(sendKeyFor(first.toSave, [tea, soup], NOW, randomUUID).key).toBe(first.key);
  });

  it("takes a new key when the list changes", () => {
    expect(sendKeyFor(first.toSave, [soup], NOW, randomUUID).key).not.toBe(first.key);
    expect(sendKeyFor(first.toSave, [{ ...soup, quantity: 3 }, tea], NOW, randomUUID).key).not.toBe(first.key);
  });

  it("treats the same list much later as a new order", () => {
    expect(sendKeyFor(first.toSave, [soup, tea], NOW + 9 * 60_000, randomUUID).key).toBe(first.key);
    expect(sendKeyFor(first.toSave, [soup, tea], NOW + 11 * 60_000, randomUUID).key).not.toBe(first.key);
  });

  it("takes a new key when the saved one is unreadable", () => {
    for (const saved of ["", "{", '{"key":"x"}', "null"]) {
      expect(z.uuid().safeParse(sendKeyFor(saved, [soup], NOW, randomUUID).key).success).toBe(true);
    }
  });
});

it("randomUUID makes valid, different ids", () => {
  const ids = Array.from({ length: 200 }, randomUUID);
  expect(ids.every((id) => z.uuidv4().safeParse(id).success)).toBe(true);
  expect(new Set(ids).size).toBe(200);
});
