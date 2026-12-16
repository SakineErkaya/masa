import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, resetDatabase } from "./helpers";

// The last line of defence against races: these hold even if the code above them has a bug
describe("ordering constraints", () => {
  let app: INestApplication;
  let db: SystemPrismaService;
  let restaurantId: string;
  let tableId: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(SystemPrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase();
    restaurantId = (await db.restaurant.create({ data: { name: "a", slug: "a" } })).id;
    tableId = (await db.table.create({ data: { restaurantId, name: "Masa 1", code: "table-code" } })).id;
  });

  const openCheck = () => db.check.create({ data: { restaurantId, tableId, joinCode: "0427" } });
  const newSession = () => db.guestSession.create({ data: { restaurantId, tableId, tokenHash: randomUUID() } });
  const sendOrder = (guestSessionId: string, data: object = {}) =>
    db.order.create({
      data: { restaurantId, tableId, guestSessionId, idempotencyKey: randomUUID(), status: "PENDING", ...data },
    });

  it("allows one open check per table, and a new one after it closes", async () => {
    const results = await Promise.allSettled([openCheck(), openCheck()]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    await db.check.updateMany({ data: { status: "CLOSED", closedAt: new Date() } });
    await expect(openCheck()).resolves.toBeDefined();
  });

  it("allows one waiting order per phone, and another once it is decided", async () => {
    const session = await newSession();
    const first = await sendOrder(session.id);
    await expect(sendOrder(session.id)).rejects.toThrow(/Unique constraint/);
    await expect(sendOrder((await newSession()).id)).resolves.toBeDefined();
    await db.order.update({ where: { id: first.id }, data: { status: "REJECTED", decidedAt: new Date() } });
    await expect(sendOrder(session.id)).resolves.toBeDefined();
  });

  it("stores the same send only once", async () => {
    const session = await newSession();
    const check = await openCheck();
    const accepted = { status: "ACCEPTED", checkId: check.id, decidedAt: new Date(), idempotencyKey: randomUUID() };
    await sendOrder(session.id, accepted);
    await expect(sendOrder(session.id, accepted)).rejects.toThrow(/Unique constraint/);
  });

  it("keeps an order off the bill until it is accepted", async () => {
    const session = await newSession();
    const check = await openCheck();
    await expect(sendOrder(session.id, { checkId: check.id })).rejects.toThrow(/Order_checkId_check/);
    await expect(sendOrder(session.id, { status: "ACCEPTED", decidedAt: new Date() })).rejects.toThrow(/Order_checkId_check/);
  });

  it("still lets a restaurant be deleted with everything in it", async () => {
    const check = await openCheck();
    const session = await newSession();
    await sendOrder(session.id, { status: "ACCEPTED", checkId: check.id, decidedAt: new Date() });
    await db.restaurant.delete({ where: { id: restaurantId } });
    expect([await db.check.count(), await db.guestSession.count(), await db.order.count()]).toEqual([0, 0, 0]);
  });
});
