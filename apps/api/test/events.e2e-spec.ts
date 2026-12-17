import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { appendEvents } from "../src/shared/events/append-events";
import { PrismaService } from "../src/shared/prisma/prisma.service";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, resetDatabase } from "./helpers";

const placed = (orderId: string) => ({ type: "ORDER_PLACED" as const, payload: { orderId } });

// The numbers are the whole point: a screen trusts that 1, 2, 3... has no holes
describe("event log", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let restaurantId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
    ({ id: restaurantId } = await app.get(SystemPrismaService).restaurant.create({ data: { name: "r", slug: "r" } }));
  });

  const seqs = async (id = restaurantId) =>
    (await prisma.forTenant(id).event.findMany({ orderBy: { seq: "asc" } })).map((e) => e.seq);

  it("numbers events from 1, several per transaction", async () => {
    const first = await prisma.tenantTransaction(restaurantId, (tx) => appendEvents(tx, restaurantId, [placed("a")]));
    const next = await prisma.tenantTransaction(restaurantId, (tx) =>
      appendEvents(tx, restaurantId, [placed("b"), placed("c")]),
    );
    expect(first.map((e) => e.seq)).toEqual([1]);
    expect(next.map((e) => e.seq)).toEqual([2, 3]);
    expect(await seqs()).toEqual([1, 2, 3]);
  });

  it("leaves no gaps when many transactions write at once", async () => {
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        prisma.tenantTransaction(restaurantId, (tx) =>
          appendEvents(tx, restaurantId, i % 2 === 0 ? [placed(`${i}`)] : [placed(`${i}a`), placed(`${i}b`)]),
        ),
      ),
    );
    expect(await seqs()).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it("gives the numbers back when the transaction rolls back", async () => {
    await expect(
      prisma.tenantTransaction(restaurantId, async (tx) => {
        await appendEvents(tx, restaurantId, [placed("lost")]);
        throw new Error("the change failed");
      }),
    ).rejects.toThrow("the change failed");
    await prisma.tenantTransaction(restaurantId, (tx) => appendEvents(tx, restaurantId, [placed("kept")]));
    expect(await seqs()).toEqual([1]);
  });

  it("counts each restaurant separately", async () => {
    const { id: other } = await app.get(SystemPrismaService).restaurant.create({ data: { name: "o", slug: "o" } });
    for (const id of [restaurantId, other, restaurantId]) {
      await prisma.tenantTransaction(id, (tx) => appendEvents(tx, id, [placed(id)]));
    }
    expect(await seqs()).toEqual([1, 2]);
    expect(await seqs(other)).toEqual([1]);
  });

  it("writes nothing for an empty list", async () => {
    await prisma.tenantTransaction(restaurantId, (tx) => appendEvents(tx, restaurantId, []));
    expect(await prisma.forTenant(restaurantId).eventCounter.findMany()).toEqual([]);
  });

  // RLS: the counter can't be bumped for a restaurant that isn't the current one
  it("refuses to write events for another restaurant", async () => {
    const { id: other } = await app.get(SystemPrismaService).restaurant.create({ data: { name: "o", slug: "o" } });
    await expect(
      prisma.tenantTransaction(restaurantId, (tx) => appendEvents(tx, other, [placed("x")])),
    ).rejects.toThrow(/row-level security/);
  });
});
