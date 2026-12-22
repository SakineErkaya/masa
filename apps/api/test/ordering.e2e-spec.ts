import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Bill, PaymentResult } from "@repo/shared/billing";
import type { GuestTableState, KitchenTickets, StaffOrders } from "@repo/shared/ordering";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { StoredEvent } from "../src/shared/events/append-events";
import { EventBus } from "../src/shared/events/event-bus";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

describe("ordering", () => {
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
    // Parallel requests need a listening server: supertest would otherwise open one per request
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

  // A phone at the table: keeps its cookie between requests
  async function newPhone(at = base) {
    const started = await http().post(`${at}/session`).expect(200);
    const cookie = `guest_token=${getCookie(started, "guest_token")?.value}`;
    const order = (quantity = 1, key: string = randomUUID(), expectedTotalKurus = quantity * 14_000) =>
      http()
        .post(`${at}/orders`)
        .set("Cookie", cookie)
        .set("Idempotency-Key", key)
        .send({ lines: [{ itemId: soupId, modifierIds: [], quantity }], expectedTotalKurus });
    return {
      cookie,
      order,
      join: (code: string) => http().post(`${at}/join`).set("Cookie", cookie).send({ code }),
      state: async () => (await http().get(`${at}/state`).set("Cookie", cookie).expect(200)).body as GuestTableState,
    };
  }
  const staffPost = (path: string, body?: object, as = staff) => http().post(`/api/${path}`).set("Cookie", as).send(body);
  const staffList = async () => (await http().get("/api/orders").set("Cookie", staff).expect(200)).body as StaffOrders;
  // First order approved: the table is open and this phone is admitted
  async function admittedPhone() {
    const phone = await newPhone();
    const sent = await phone.order().expect(200);
    await staffPost(`orders/${(sent.body as GuestTableState).orders[0]?.id}/accept`).expect(204);
    return phone;
  }
  const setStatus = (status: string, itemIds: (string | undefined)[], as = staff, from?: string) =>
    staffPost("orders/items/status", { status, itemIds, from }, as);
  const kitchenList = async (as = staff) =>
    (await http().get("/api/kitchen/tickets").set("Cookie", as).expect(200)).body as KitchenTickets;
  const itemIdsNow = async () => (await staffList()).orders.flatMap((order) => order.items.map((item) => item.id));
  async function serveEverything() {
    const ids = await itemIdsNow();
    for (const status of ["FIRED", "READY", "SERVED"]) await setStatus(status, ids).expect(204);
  }
  // The cash desk takes what is left in one card payment, so the table can be closed
  async function payInFull(checkId: string | undefined) {
    const bill = (await http().get(`/api/checks/${checkId}/bill`).set("Cookie", staff).expect(200)).body as Bill;
    const paid = await http()
      .post(`/api/checks/${checkId}/payments`)
      .set("Cookie", staff)
      .set("Idempotency-Key", randomUUID())
      .send({ version: bill.version, method: "CARD", amountKurus: bill.remainingKurus })
      .expect(200);
    return (paid.body as PaymentResult).paymentId;
  }
  const memberCookie = async (role: "KITCHEN" | "WAITER" | "CASHIER") =>
    loginCookie(app, (await seedMember(app, restaurantId, role, `${role.toLowerCase()}@example.com`)).email);
  const codeOf = async (phone: { state: () => Promise<GuestTableState> }) => (await phone.state()).joinCode ?? "";
  const wrong = (code: string) => (code === "0000" ? "0001" : "0000");

  it("keeps the first order waiting, then opens the table when staff approve it", async () => {
    const phone = await newPhone();
    const sent = await phone.order(2).expect(200);
    expect(sent.body).toEqual({
      isAdmitted: false,
      joinCode: null,
      canJoin: false,
      call: null,
      closed: null,
      orders: [
        {
          id: expect.any(String),
          state: "WAITING",
          createdAt: expect.any(String),
          totalKurus: 28_000,
          // Exactly these fields: no VAT rate, station or kitchen data
          items: [
            {
              id: expect.any(String),
              menuItemId: soupId,
              name: "Mercimek",
              quantity: 2,
              choices: [],
              note: null,
              unitPriceKurus: 14_000,
              isCancelled: false,
            },
          ],
        },
      ],
    });
    const before = await staffList();
    expect(before.checks).toEqual([]);
    expect(before.orders).toMatchObject([{ state: "WAITING", tableName: "Masa 7" }]);

    await staffPost(`orders/${before.orders[0]?.id}/accept`).expect(204);
    const state = await phone.state();
    expect(state).toMatchObject({ isAdmitted: true, orders: [{ state: "RECEIVED" }] });
    expect(state.joinCode).toMatch(/^[0-9]{4}$/);
    expect((await staffList()).checks).toMatchObject([{ tableId, tableName: "Masa 7", joinCode: state.joinCode }]);

    const next = await phone.order().expect(200);
    expect((next.body as GuestTableState).orders.map((o) => o.state)).toEqual(["RECEIVED", "RECEIVED"]);
  });

  it("stores nothing for someone who only looks at the menu", async () => {
    const res = await http().get(`${base}/state`).expect(200);
    expect(res.body).toEqual({ isAdmitted: false, joinCode: null, canJoin: false, call: null, closed: null, orders: [] });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(await db.guestSession.count()).toBe(0);
  });

  it("gives the phone a cookie scripts can't read, and reuses it", async () => {
    const first = await http().post(`${base}/session`).expect(200);
    const cookie = getCookie(first, "guest_token");
    expect(cookie?.raw).toMatch(/HttpOnly/);
    expect(cookie?.raw).toMatch(/SameSite=Lax/);
    const again = await http().post(`${base}/session`).set("Cookie", `guest_token=${cookie?.value}`).expect(200);
    expect(getCookie(again, "guest_token")).toBeUndefined();
    expect(await db.guestSession.count()).toBe(1);
    // Only a hash is stored
    expect((await db.guestSession.findFirstOrThrow()).tokenHash).not.toBe(cookie?.value);
  });

  it("refuses an order without a session or without an idempotency key", async () => {
    const body = { lines: [{ itemId: soupId, modifierIds: [], quantity: 1 }], expectedTotalKurus: 14_000 };
    const noSession = await http().post(`${base}/orders`).set("Idempotency-Key", randomUUID()).send(body).expect(409);
    expect(noSession.body).toMatchObject({ reason: "SESSION_REQUIRED" });
    const { cookie } = await newPhone();
    await http().post(`${base}/orders`).set("Cookie", cookie).send(body).expect(400);
  });

  describe("sending", () => {
    it("creates one order however often the same send arrives, even at once", async () => {
      const phone = await newPhone();
      const key = randomUUID();
      const responses = await Promise.all(Array.from({ length: 5 }, () => phone.order(1, key)));
      expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      // A late retry succeeds although the dish is gone by now
      await db.menuItem.update({ where: { id: soupId }, data: { isAvailable: false } });
      await phone.order(1, key).expect(200);
      expect(await db.order.count()).toBe(1);
      expect(await db.orderItem.count()).toBe(1);
    });

    it("lets a phone have one order waiting for approval", async () => {
      const phone = await newPhone();
      await phone.order().expect(200);
      const second = await phone.order().expect(409);
      expect(second.body).toMatchObject({ reason: "ORDER_WAITING" });
      expect(await db.order.count()).toBe(1);
    });

    it("refuses a total the guest hasn't seen and tells the new one", async () => {
      const phone = await newPhone();
      await db.menuItem.update({ where: { id: soupId }, data: { priceKurus: 15_000 } });
      const res = await phone.order(2).expect(409);
      expect(res.body).toMatchObject({ reason: "PRICE_CHANGED", totalKurus: 30_000 });
      expect(await db.order.count()).toBe(0);
    });

    it("names the lines that can't be ordered", async () => {
      const phone = await newPhone();
      await db.menuItem.update({ where: { id: soupId }, data: { isAvailable: false } });
      const res = await phone.order().expect(409);
      expect(res.body).toMatchObject({ reason: "MENU_CHANGED", problems: [{ line: 0, problem: "SOLD_OUT" }] });
    });

    it("keeps the price and name of a past order when the menu changes", async () => {
      const phone = await newPhone();
      await phone.order().expect(200);
      await db.menuItem.update({ where: { id: soupId }, data: { priceKurus: 99_000, name: "Yeni ad" } });
      expect((await phone.state()).orders[0]).toMatchObject({ totalKurus: 14_000, items: [{ name: "Mercimek" }] });
    });

    it("takes a note per line to the staff and the kitchen, tidied up", async () => {
      const phone = await newPhone();
      const send = (lines: object[]) =>
        http()
          .post(`${base}/orders`)
          .set("Cookie", phone.cookie)
          .set("Idempotency-Key", randomUUID())
          .send({ lines, expectedTotalKurus: 28_000 });
      await send([{ itemId: soupId, modifierIds: [], quantity: 1, note: "x".repeat(141) }]).expect(400);
      const sent = await send([
        { itemId: soupId, modifierIds: [], quantity: 1, note: "  limonsuz\n lütfen " },
        { itemId: soupId, modifierIds: [], quantity: 1, note: "   " },
      ]).expect(200);
      expect((sent.body as GuestTableState).orders[0]?.items.map((item) => item.note)).toEqual(["limonsuz lütfen", null]);

      const waiting = await staffList();
      expect(waiting.orders[0]?.items.map((item) => item.note)).toEqual(["limonsuz lütfen", null]);
      await staffPost(`orders/${waiting.orders[0]?.id}/accept`).expect(204);
      const { tickets } = await kitchenList(await memberCookie("KITCHEN"));
      expect(tickets[0]?.items.map((item) => item.note)).toEqual(["limonsuz lütfen", null]);
    });
  });

  describe("table code", () => {
    it("admits a friend, who then orders without approval", async () => {
      const code = await codeOf(await admittedPhone());
      const friend = await newPhone();
      expect(await friend.state()).toMatchObject({ isAdmitted: false, joinCode: null, canJoin: true });
      expect((await friend.join(code).expect(200)).body).toMatchObject({ isAdmitted: true, joinCode: code });
      expect((await friend.order().expect(200)).body).toMatchObject({ orders: [{ state: "RECEIVED" }] });
    });

    it("accepts the order a friend had already sent", async () => {
      const code = await codeOf(await admittedPhone());
      const friend = await newPhone();
      await friend.order().expect(200);
      expect((await friend.join(code).expect(200)).body).toMatchObject({ orders: [{ state: "RECEIVED" }] });
    });

    it("counts guesses sent at the same moment, then locks even for the right code", async () => {
      const first = await admittedPhone();
      const code = await codeOf(first);
      const stranger = await newPhone();
      const guesses = await Promise.all(Array.from({ length: 25 }, () => stranger.join(wrong(code))));
      const reasons = guesses.map((r) => (r.body as { reason: string }).reason);
      expect(reasons.filter((r) => r === "WRONG_CODE")).toHaveLength(10);
      expect(reasons.filter((r) => r === "CODE_LOCKED")).toHaveLength(15);

      await stranger.join(code).expect(409);
      // The stranger can still ask for approval; the admitted phone keeps ordering
      expect((await stranger.order().expect(200)).body).toMatchObject({ canJoin: false, orders: [{ state: "WAITING" }] });
      await first.order().expect(200);
      expect(await first.state()).toMatchObject({ isAdmitted: true, joinCode: null });
    });

    it("dies with the check, together with every phone's admission", async () => {
      const phone = await admittedPhone();
      const code = await codeOf(phone);
      await serveEverything();
      const checkId = (await staffList()).checks[0]?.id;
      await payInFull(checkId);
      await staffPost(`checks/${checkId}/close`).expect(204);
      expect(await phone.state()).toEqual({
        isAdmitted: false,
        joinCode: null,
        canJoin: false,
        call: null,
        closed: { closedAt: expect.any(String), items: [{ menuItemId: soupId, name: "Mercimek", quantity: 1 }] },
        orders: [],
      });
      await (await newPhone()).join(code).expect(409);
      // A new sitting starts: the thank-you is over
      expect((await phone.order().expect(200)).body).toMatchObject({ closed: null, orders: [{ state: "WAITING" }] });
    });

    it("thanks the phones of the closed table for what they ordered, for a while", async () => {
      const first = await admittedPhone();
      const friend = await newPhone();
      await friend.join(await codeOf(first)).expect(200);
      await friend.order(2).expect(200);
      await first.order(3).expect(200);
      const passerBy = await newPhone();
      // A cancelled line was never eaten
      const firstItems = (await first.state()).orders.flatMap((order) => order.items);
      await setStatus("VOID", [firstItems[0]?.id]).expect(204);

      const eaten = (await staffList()).orders.flatMap((order) => order.items.filter((item) => item.status !== "VOID"));
      for (const status of ["FIRED", "READY", "SERVED"]) await setStatus(status, eaten.map((item) => item.id)).expect(204);
      const checkId = (await staffList()).checks[0]?.id;
      await payInFull(checkId);
      await staffPost(`checks/${checkId}/close`).expect(204);

      expect((await first.state()).closed?.items).toEqual([{ menuItemId: soupId, name: "Mercimek", quantity: 1 }]);
      expect((await friend.state()).closed?.items).toEqual([{ menuItemId: soupId, name: "Mercimek", quantity: 2 }]);
      expect((await passerBy.state()).closed).toBeNull();
      expect(((await http().get(`${base}/state`).expect(200)).body as GuestTableState).closed).toBeNull();

      await db.check.update({ where: { id: checkId }, data: { closedAt: new Date(Date.now() - 3 * 60 * 60 * 1000) } });
      expect((await first.state()).closed).toBeNull();
    });

    it("doesn't work at another table", async () => {
      const phone = await admittedPhone();
      await db.table.create({ data: { restaurantId, name: "Masa 8", code: "table-eight" } });
      const other = base.replace("table-seven", "table-eight");
      const state = await http().get(`${other}/state`).set("Cookie", phone.cookie).expect(200);
      expect(state.body).toEqual({ isAdmitted: false, joinCode: null, canJoin: false, call: null, closed: null, orders: [] });
      await http().post(`${other}/join`).set("Cookie", phone.cookie).send({ code: "1234" }).expect(409);
    });
  });

  describe("staff", () => {
    it("opens one check when two orders of a table are approved at once", async () => {
      const phones = [await newPhone(), await newPhone()];
      for (const phone of phones) await phone.order().expect(200);
      const { orders } = await staffList();
      const results = await Promise.all(orders.map((order) => staffPost(`orders/${order.id}/accept`)));
      expect(results.map((r) => r.status)).toEqual([204, 204]);
      expect(await db.check.count()).toBe(1);
      const codes = await Promise.all(phones.map(codeOf));
      expect(codes[0]).toBe(codes[1]);
    });

    it("decides an order once, and a refused decision leaves no open table behind", async () => {
      const phone = await newPhone();
      await phone.order().expect(200);
      const id = (await staffList()).orders[0]?.id;
      await staffPost(`orders/${id}/reject`).expect(204);
      await staffPost(`orders/${id}/accept`).expect(409);
      expect(await db.check.count()).toBe(0);
      expect(await phone.state()).toMatchObject({ isAdmitted: false, orders: [{ state: "REJECTED" }] });
      // Rejected isn't banned: the phone may ask again
      await phone.order().expect(200);
    });

    it("opens a table while seating guests; opening it twice gives the same check", async () => {
      const first = await staffPost("checks", { tableId }).expect(200);
      const second = await staffPost("checks", { tableId }).expect(200);
      expect(second.body).toEqual(first.body);
      const phone = await newPhone();
      await phone.join((first.body as { joinCode: string }).joinCode).expect(200);
      expect((await phone.order().expect(200)).body).toMatchObject({ orders: [{ state: "RECEIVED" }] });
    });

    it("limits decisions by role", async () => {
      const phone = await newPhone();
      await phone.order().expect(200);
      const id = (await staffList()).orders[0]?.id;
      const [kitchen, waiter] = [await memberCookie("KITCHEN"), await memberCookie("WAITER")];
      await staffPost(`orders/${id}/accept`, undefined, kitchen).expect(403);
      await staffPost(`orders/${id}/accept`, undefined, waiter).expect(204);
      await staffPost(`checks/${(await staffList()).checks[0]?.id}/close`, undefined, waiter).expect(403);
      await http().get("/api/orders").expect(401);
    });

    it("can't see or touch another restaurant's orders and tables", async () => {
      await admittedPhone();
      const { orders, checks } = await staffList();
      const stranger = await loginCookie(app, (await seedOwner(app, "other@example.com")).email);
      expect((await http().get("/api/orders").set("Cookie", stranger).expect(200)).body).toMatchObject({ checks: [], orders: [] });
      await staffPost(`orders/${orders[0]?.id}/reject`, undefined, stranger).expect(404);
      await staffPost(`checks/${checks[0]?.id}/close`, undefined, stranger).expect(404);
      await staffPost("checks", { tableId }, stranger).expect(404);
      await setStatus("FIRED", [orders[0]?.items[0]?.id], stranger).expect(409);
      expect((await http().get("/api/tables").set("Cookie", stranger).expect(200)).body).toEqual({ tables: [] });
    });
  });

  describe("item status", () => {
    it("moves items step by step, and the guest follows", async () => {
      const phone = await admittedPhone();
      const ids = await itemIdsNow();
      const stateNow = async () => (await phone.state()).orders[0]?.state;
      await setStatus("SERVED", ids).expect(409); // not ready yet
      for (const [status, state] of [
        ["FIRED", "PREPARING"],
        ["READY", "READY"],
        ["SERVED", "SERVED"],
      ] as const) {
        await setStatus(status, ids).expect(204);
        expect(await stateNow()).toBe(state);
      }
      await setStatus("VOID", ids).expect(409); // already on the table
    });

    it("changes all the items or none", async () => {
      const phone = await admittedPhone();
      const [first] = await itemIdsNow();
      await phone.order().expect(200);
      await setStatus("FIRED", [first]).expect(204);
      await setStatus("FIRED", await itemIdsNow()).expect(409);
      const statuses = (await staffList()).orders.flatMap((order) => order.items.map((item) => item.status));
      expect(statuses).toEqual(["FIRED", "NEW"]);
    });

    it("lets one of two simultaneous taps through", async () => {
      await admittedPhone();
      const ids = await itemIdsNow();
      const results = await Promise.all([setStatus("FIRED", ids), setStatus("FIRED", ids)]);
      expect(results.map((r) => r.status).sort()).toEqual([204, 409]);
    });

    it("won't cook an order nobody approved", async () => {
      const phone = await newPhone();
      await phone.order().expect(200);
      await setStatus("FIRED", await itemIdsNow()).expect(409);
    });

    it("takes a cancelled item off the total; only managers may cancel", async () => {
      const phone = await admittedPhone();
      const ids = await itemIdsNow();
      await setStatus("VOID", ids, await memberCookie("WAITER")).expect(403);
      await setStatus("FIRED", ids, await memberCookie("CASHIER")).expect(403);
      await setStatus("VOID", ids).expect(204);
      expect((await phone.state()).orders[0]).toMatchObject({
        state: "CANCELLED",
        totalKurus: 0,
        items: [{ isCancelled: true }],
      });
    });

    it("lets the kitchen make a plate ready in one tap, take it back and hand it over", async () => {
      await admittedPhone();
      const ids = await itemIdsNow();
      const kitchen = await memberCookie("KITCHEN");
      const item = async () => (await kitchenList(kitchen)).tickets[0]?.items[0];

      await setStatus("READY", ids, kitchen).expect(204);
      expect((await item())?.readyAt).toEqual(expect.any(String));

      // A stale screen asking for FIRED can't pull a ready plate back; only a named "from" can
      await setStatus("FIRED", ids, kitchen).expect(409);
      await setStatus("FIRED", ids, kitchen, "READY").expect(204);
      expect(await item()).toMatchObject({ status: "FIRED", readyAt: null });

      await setStatus("READY", ids, kitchen).expect(204);
      await setStatus("SERVED", ids, kitchen).expect(204);
      expect((await item())?.servedAt).toEqual(expect.any(String));
      // No way back from the table, and "from" has to match the item
      await setStatus("READY", ids, kitchen, "SERVED").expect(400);
      await setStatus("VOID", ids, staff, "READY").expect(409);
    });

    it("keeps a table open until everything is served or cancelled", async () => {
      await admittedPhone();
      const checkId = (await staffList()).checks[0]?.id;
      const refused = await staffPost(`checks/${checkId}/close`).expect(409);
      expect((refused.body as { message: string }).message).toContain("1 ürün");
      await serveEverything();
      await payInFull(checkId);
      await staffPost(`checks/${checkId}/close`).expect(204);
    });
  });

  // Every change tells about itself: same transaction, numbered, addressed to its table
  describe("events", () => {
    const events = async () =>
      (await db.event.findMany({ where: { restaurantId }, orderBy: { seq: "asc" } })).map(
        ({ seq, type, tableId: table, payload }) => ({ seq, type, tableId: table, payload }),
      );
    const types = async () => (await events()).map((event) => event.type);

    it("tells the whole story of a table, numbered from 1", async () => {
      const phone = await newPhone();
      const orderId = ((await phone.order().expect(200)).body as GuestTableState).orders[0]?.id;
      await staffPost(`orders/${orderId}/accept`).expect(204);
      await serveEverything();
      const checkId = (await staffList()).checks[0]?.id;
      const paymentId = await payInFull(checkId);
      await staffPost(`checks/${checkId}/close`).expect(204);

      const itemIds = await db.orderItem.findMany({ select: { id: true } });
      const items = (status: string) => ({ itemIds: itemIds.map((item) => item.id), status });
      expect(await events()).toEqual([
        { seq: 1, type: "ORDER_PLACED", tableId, payload: { orderId } },
        { seq: 2, type: "CHECK_OPENED", tableId, payload: { checkId } },
        { seq: 3, type: "ORDER_ACCEPTED", tableId, payload: { orderId, checkId } },
        { seq: 4, type: "ITEMS_STATUS_CHANGED", tableId, payload: items("FIRED") },
        { seq: 5, type: "ITEMS_STATUS_CHANGED", tableId, payload: items("READY") },
        { seq: 6, type: "ITEMS_STATUS_CHANGED", tableId, payload: items("SERVED") },
        { seq: 7, type: "PAYMENT_RECORDED", tableId, payload: { checkId, paymentId } },
        { seq: 8, type: "CHECK_CLOSED", tableId, payload: { checkId } },
      ]);
    });

    it("writes nothing for a refused change or a repeated send", async () => {
      const phone = await newPhone();
      const key = randomUUID();
      await phone.order(1, key).expect(200);
      await phone.order(1, key).expect(200);
      await phone.order(1, randomUUID(), 0).expect(409);
      const orderId = (await staffList()).orders[0]?.id;
      await staffPost(`orders/${orderId}/reject`).expect(204);
      await staffPost(`orders/${orderId}/accept`).expect(409);
      expect(await types()).toEqual(["ORDER_PLACED", "ORDER_REJECTED"]);
    });

    it("tells once that a table opened, however many approvals open it", async () => {
      const [first, second] = await Promise.all([newPhone(), newPhone()]);
      await Promise.all([first?.order().expect(200), second?.order().expect(200)]);
      const ids = (await staffList()).orders.map((order) => order.id);
      await Promise.all(ids.map((id) => staffPost(`orders/${id}/accept`).expect(204)));
      await staffPost("checks", { tableId }).expect(200);
      const opened = (await types()).filter((type) => type === "CHECK_OPENED");
      expect(opened).toHaveLength(1);
    });

    it("tells when a friend's waiting order is accepted by the code", async () => {
      const host = await admittedPhone();
      const friend = await newPhone();
      await friend.order().expect(200);
      await friend.join(await codeOf(host)).expect(200);
      expect((await types()).slice(-2)).toEqual(["ORDER_PLACED", "ORDER_ACCEPTED"]);
    });

    it("splits one tap over two tables into one event per table", async () => {
      await admittedPhone();
      await db.table.create({ data: { restaurantId, name: "Masa 8", code: "table-eight" } });
      const other = await newPhone(base.replace("table-seven", "table-eight"));
      await staffPost(`orders/${((await other.order().expect(200)).body as GuestTableState).orders[0]?.id}/accept`).expect(204);
      await setStatus("FIRED", await itemIdsNow()).expect(204);

      const fired = (await events()).filter((event) => event.type === "ITEMS_STATUS_CHANGED");
      expect(fired.map((event) => event.tableId).sort()).toEqual(
        [tableId, (await db.table.findFirstOrThrow({ where: { code: "table-eight" } })).id].sort(),
      );
      expect(fired.every((event) => (event.payload as { itemIds: string[] }).itemIds.length === 1)).toBe(true);
    });

    it("hands the events to listeners after they are stored", async () => {
      const heard: StoredEvent[] = [];
      const stop = app.get(EventBus).subscribe((published) => heard.push(...published));
      try {
        await (await newPhone()).order().expect(200);
      } finally {
        stop();
      }
      expect(heard).toEqual([{ restaurantId, seq: 1, type: "ORDER_PLACED", tableId, payload: expect.any(Object) }]);
    });
  });

  describe("kitchen screen", () => {
    it("shows approved orders of open tables, oldest first, without prices", async () => {
      const first = await admittedPhone();
      await first.order(2).expect(200);
      await (await newPhone()).order().expect(200); // waiting for approval: not the kitchen's yet

      const { now, tickets } = await kitchenList(await memberCookie("KITCHEN"));
      expect(now).toEqual(expect.any(String));
      expect(tickets).toHaveLength(2);
      expect(tickets[0]).toEqual({
        orderId: expect.any(String),
        tableId,
        tableName: "Masa 7",
        acceptedAt: expect.any(String),
        items: [
          {
            id: expect.any(String),
            name: "Mercimek",
            quantity: 1,
            choices: [],
            note: null,
            station: "HOT",
            status: "NEW",
            readyAt: null,
            servedAt: null,
          },
        ],
      });
      expect(tickets[1]?.items[0]?.quantity).toBe(2);
    });

    it("forgets a table once it is closed, and shows nothing to another restaurant", async () => {
      await admittedPhone();
      const stranger = await loginCookie(app, (await seedOwner(app, "other@example.com")).email);
      expect((await kitchenList(stranger)).tickets).toEqual([]);

      await serveEverything();
      expect((await kitchenList()).tickets).toHaveLength(1); // served plates stay for "Son biten"
      const checkId = (await staffList()).checks[0]?.id;
      await payInFull(checkId);
      await staffPost(`checks/${checkId}/close`).expect(204);
      expect((await kitchenList()).tickets).toEqual([]);
      await http().get("/api/kitchen/tickets").expect(401);
    });
  });

  it("lists active tables in floor order, without their QR codes", async () => {
    await db.table.create({ data: { restaurantId, name: "Eski", code: "old-table", archivedAt: new Date() } });
    await db.table.create({ data: { restaurantId, name: "Masa 8", code: "table-eight", position: 1 } });
    const { body } = await http().get("/api/tables").set("Cookie", await memberCookie("CASHIER")).expect(200);
    expect(body).toEqual({ tables: [{ id: tableId, name: "Masa 7" }, { id: expect.any(String), name: "Masa 8" }] });
    await http().get("/api/tables").expect(401);
  });
});
