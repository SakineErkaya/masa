import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Bill } from "@repo/shared/billing";
import type { GuestTableState, StaffOrders, WaiterCall } from "@repo/shared/ordering";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

describe("waiter calls", () => {
  let app: INestApplication;
  let db: SystemPrismaService;
  let restaurantId: string;
  let staff: string;
  let base: string;
  let tableId: string;
  let soupId: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(SystemPrismaService);
    // Parallel requests need a listening server
    await app.listen(0);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase();
    const owner = await seedOwner(app);
    restaurantId = owner.restaurant.id;
    staff = await loginCookie(app, owner.email);
    tableId = (await db.table.create({ data: { restaurantId, name: "Masa 7", code: "table-seven" } })).id;
    base = `/api/public/restaurants/${owner.restaurant.slug}/tables/table-seven`;
    const category = await db.category.create({ data: { restaurantId, name: "Çorbalar" } });
    soupId = (
      await db.menuItem.create({
        data: { restaurantId, categoryId: category.id, name: "Mercimek", priceKurus: 14_000, vatRate: 10, station: "HOT" },
      })
    ).id;
  });

  async function newPhone() {
    const started = await http().post(`${base}/session`).expect(200);
    const cookie = `guest_token=${getCookie(started, "guest_token")?.value}`;
    return {
      cookie,
      call: (reason: string) => http().post(`${base}/call`).set("Cookie", cookie).send({ reason }),
      cancel: () => http().delete(`${base}/call`).set("Cookie", cookie),
      order: () =>
        http()
          .post(`${base}/orders`)
          .set("Cookie", cookie)
          .set("Idempotency-Key", randomUUID())
          .send({ lines: [{ itemId: soupId, modifierIds: [], quantity: 1 }], expectedTotalKurus: 14_000 }),
      state: async () => (await http().get(`${base}/state`).set("Cookie", cookie).expect(200)).body as GuestTableState,
    };
  }
  const list = async (as = staff) => (await http().get("/api/waiter-calls").set("Cookie", as).expect(200)).body as { calls: WaiterCall[] };
  const resolve = (id: string | undefined, as = staff) => http().post(`/api/waiter-calls/${id}/resolve`).set("Cookie", as);
  const memberCookie = async (role: "KITCHEN" | "WAITER" | "CASHIER") =>
    loginCookie(app, (await seedMember(app, restaurantId, role, `${role.toLowerCase()}@example.com`)).email);
  const eventTypes = async () =>
    (await db.event.findMany({ where: { restaurantId }, orderBy: { seq: "asc" } })).map((e) => e.type);

  it("lets a phone call a waiter and shows the call to the floor", async () => {
    const phone = await newPhone();
    const called = await phone.call("WAITER").expect(200);
    expect((called.body as GuestTableState).call).toEqual({ reason: "WAITER", createdAt: expect.any(String) });

    expect(await list()).toEqual({
      calls: [{ id: expect.any(String), tableId, tableName: "Masa 7", reason: "WAITER", createdAt: expect.any(String) }],
    });
    expect(await eventTypes()).toEqual(["WAITER_CALLED"]);
  });

  it("needs a guest session, and shows no call to a phone without one", async () => {
    await http().post(`${base}/call`).send({ reason: "WAITER" }).expect(409);
    const phone = await newPhone();
    await phone.call("WAITER").expect(200);
    // Only looking at the menu: the table's call stays between its phones and the staff
    expect(((await http().get(`${base}/state`).expect(200)).body as GuestTableState).call).toBeNull();
  });

  it("rejects an unknown reason", async () => {
    const phone = await newPhone();
    await phone.call("DESSERT").expect(400);
  });

  it("keeps one open call per table, even when two phones call at once", async () => {
    const [first, second] = [await newPhone(), await newPhone()];
    await Promise.all([first.call("WAITER").expect(200), second.call("WAITER").expect(200)]);
    await first.call("WAITER").expect(200);
    expect((await list()).calls).toHaveLength(1);
    // The other phone at the table sees the same call
    expect((await second.state()).call).toMatchObject({ reason: "WAITER" });
  });

  it("turns a call into a bill request, never back", async () => {
    const phone = await newPhone();
    await phone.call("WAITER").expect(200);
    await phone.call("BILL").expect(200);
    await phone.call("WAITER").expect(200);
    expect((await list()).calls).toMatchObject([{ reason: "BILL" }]);
  });

  it("lets any phone at the table take the call back", async () => {
    const [first, second] = [await newPhone(), await newPhone()];
    await first.call("BILL").expect(200);
    const cancelled = await second.cancel().expect(200);
    expect((cancelled.body as GuestTableState).call).toBeNull();
    expect((await list()).calls).toEqual([]);
    // Nothing open: taking it back again changes nothing
    await second.cancel().expect(200);
    expect(await eventTypes()).toEqual(["WAITER_CALLED", "WAITER_CALL_RESOLVED"]);
  });

  it("closes the call once when two waiters go at once", async () => {
    const phone = await newPhone();
    await phone.call("WAITER").expect(200);
    const id = (await list()).calls[0]?.id;
    await Promise.all([resolve(id).expect(204), resolve(id).expect(204)]);
    expect((await list()).calls).toEqual([]);
    expect((await phone.state()).call).toBeNull();
    expect(await eventTypes()).toEqual(["WAITER_CALLED", "WAITER_CALL_RESOLVED"]);
    const stored = await db.waiterCall.findUniqueOrThrow({ where: { id } });
    expect(stored.resolvedById).not.toBeNull();

    // After "Gittim" the table can call again
    await phone.call("WAITER").expect(200);
    expect((await list()).calls).toHaveLength(1);
  });

  it("answers 404 for a call that isn't there, or is another restaurant's", async () => {
    await resolve(randomUUID()).expect(404);
    await resolve("not-a-uuid").expect(400);

    const other = await seedOwner(app, "other@example.com");
    const otherTable = await db.table.create({ data: { restaurantId: other.restaurant.id, name: "Masa 1", code: "other-one" } });
    const session = await db.guestSession.create({
      data: { restaurantId: other.restaurant.id, tableId: otherTable.id, tokenHash: "other-hash" },
    });
    const foreign = await db.waiterCall.create({
      data: { restaurantId: other.restaurant.id, tableId: otherTable.id, guestSessionId: session.id, reason: "WAITER" },
    });
    await resolve(foreign.id).expect(404);
    expect((await db.waiterCall.findUniqueOrThrow({ where: { id: foreign.id } })).resolvedAt).toBeNull();
  });

  it("lets the floor staff answer calls, not the kitchen", async () => {
    const phone = await newPhone();
    await phone.call("WAITER").expect(200);
    const kitchen = await memberCookie("KITCHEN");
    await http().get("/api/waiter-calls").set("Cookie", kitchen).expect(403);
    const id = (await list()).calls[0]?.id;
    await resolve(id, kitchen).expect(403);
    await resolve(id, await memberCookie("WAITER")).expect(204);
    await phone.call("BILL").expect(200);
    await resolve((await list()).calls[0]?.id, await memberCookie("CASHIER")).expect(204);
  });

  it("closes the open call when the table's check is closed", async () => {
    const phone = await newPhone();
    const sent = await phone.order().expect(200);
    await http()
      .post(`/api/orders/${(sent.body as GuestTableState).orders[0]?.id}/accept`)
      .set("Cookie", staff)
      .expect(204);
    await phone.call("BILL").expect(200);

    const { checks, orders } = (await http().get("/api/orders").set("Cookie", staff).expect(200)).body as StaffOrders;
    const checkId = checks[0]?.id;
    const itemIds = orders.flatMap((order) => order.items.map((item) => item.id));
    for (const status of ["FIRED", "READY", "SERVED"]) {
      await http().post("/api/orders/items/status").set("Cookie", staff).send({ status, itemIds }).expect(204);
    }
    const bill = (await http().get(`/api/checks/${checkId}/bill`).set("Cookie", staff).expect(200)).body as Bill;
    await http()
      .post(`/api/checks/${checkId}/payments`)
      .set("Cookie", staff)
      .set("Idempotency-Key", randomUUID())
      .send({ version: bill.version, method: "CARD", amountKurus: bill.remainingKurus })
      .expect(200);
    await http().post(`/api/checks/${checkId}/close`).set("Cookie", staff).expect(204);

    expect((await list()).calls).toEqual([]);
    expect(await db.waiterCall.count({ where: { restaurantId, resolvedAt: null } })).toBe(0);
  });
});
