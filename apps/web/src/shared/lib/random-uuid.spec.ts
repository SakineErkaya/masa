import { expect, it } from "vitest";
import { z } from "zod";
import { randomUUID } from "./random-uuid";

it("makes valid, different ids", () => {
  const ids = Array.from({ length: 200 }, randomUUID);
  expect(ids.every((id) => z.uuidv4().safeParse(id).success)).toBe(true);
  expect(new Set(ids).size).toBe(200);
});
