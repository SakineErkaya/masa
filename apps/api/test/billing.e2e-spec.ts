import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Bill, Bills, PaymentResult } from "@repo/shared/billing";
import type { GuestTableState, StaffOrders } from "@repo/shared/ordering";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

// 295,00 köfte (VAT 10) and 40,00 ayran (VAT 20), sent by a phone and approved by staff
const KOFTE = 29_500;
const AYRAN = 4_000;

describe("billing", () => {
  let app: INestApplication;
  let db: SystemPrismaService;
  let restaurantId: string;
  let staff: string;
  let base: string;
  let kofteId: string;
  let ayranId: string;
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
    await db.table.create({ data: { restaurantId, name: "Masa 4", code: "table-four" } });
    base = `/api/public/restaurants/${owner.restaurant.slug}/tables/table-four`;
    const category = await db.category.create({ data: { restaurantId, name: "Ana yemek" } });
    const item = (name: string, priceKurus: number, vatRate: number) =>
      db.menuItem.create({ data: { restaurantId, categoryId: category.id, name, priceKurus, vatRate, station: "HOT" } });
    kofteId = (await item("Köfte", KOFTE, 10)).id;
    ayranId = (await item("Ayran", AYRAN, 20)).id;
  });

  // A phone orders, staff approve: the table is open with these lines on its bill
  let phoneCookie = "";
  async function order(kofte: number, ayran: number) {
    if (!phoneCookie) {
      const started = await http().post(`${base}/session`).expect(200);
      phoneCookie = `guest_token=${getCookie(started, "guest_token")?.value}`;
    }
    const lines = [
      ...(kofte ? [{ itemId: kofteId, modifierIds: [], quantity: kofte }] : []),
      ...(ayran ? [{ itemId: ayranId, modifierIds: [], quantity: ayran }] : []),
    ];
    await http()
      .post(`${base}/orders`)
      .set("Cookie", phoneCookie)
      .set("Idempotency-Key", randomUUID())
      .send({ lines, expectedTotalKurus: kofte * KOFTE + ayran * AYRAN })
      .expect(200);
    const orders = (await http().get("/api/orders").set("Cookie", staff).expect(200)).body as StaffOrders;
    for (const waiting of orders.orders.filter((o) => o.state === "WAITING")) {
      await http().post(`/api/orders/${waiting.id}/accept`).set("Cookie", staff).expect(204);
    }
    return orders.checks[0]?.id ?? (await openCheckId());
  }
  const openCheckId = async () =>
    ((await http().get("/api/orders").set("Cookie", staff).expect(200)).body as StaffOrders).checks[0]?.id ?? "";

  const getBill = async (checkId: string, as = staff) =>
    (await http().get(`/api/checks/${checkId}/bill`).set("Cookie", as).expect(200)).body as Bill;
  const pay = (checkId: string, body: object, key: string = randomUUID(), as = staff) =>
    http().post(`/api/checks/${checkId}/payments`).set("Cookie", as).set("Idempotency-Key", key).send(body);
  const close = (checkId: string) => http().post(`/api/checks/${checkId}/close`).set("Cookie", staff);
  const lineOf = (bill: Bill, name: string) => bill.lines.find((line) => line.name === name);
  const serveAll = async () => {
    const orders = (await http().get("/api/orders").set("Cookie", staff).expect(200)).body as StaffOrders;
    const itemIds = orders.orders.flatMap((o) => o.items.filter((i) => i.status !== "VOID").map((i) => i.id));
    for (const status of ["FIRED", "READY", "SERVED"]) {
      await http().post("/api/orders/items/status").set("Cookie", staff).send({ status, itemIds }).expect(204);
    }
  };
  const paymentEvents = async () =>
    (await db.event.findMany({ where: { restaurantId }, orderBy: { seq: "asc" } }))
      .map((event) => event.type)
      .filter((type) => type.startsWith("PAYMENT_"));

  beforeEach(() => {
    phoneCookie = "";
  });

  it("shows the bill: lines, totals, VAT per rate and the version to pay against", async () => {
    const checkId = await order(2, 1);
    const bill = await getBill(checkId);
    expect(bill).toMatchObject({
      checkId,
      tableName: "Masa 4",
      // Opened (accepting doesn't count twice): one accepted order
      version: 1,
      totalKurus: 2 * KOFTE + AYRAN,
      paidKurus: 0,
      remainingKurus: 2 * KOFTE + AYRAN,
      payments: [],
      vat: [
        { rate: 10, totalKurus: 59_000, vatKurus: 5_364 },
        { rate: 20, totalKurus: 4_000, vatKurus: 667 },
      ],
    });
    expect(lineOf(bill, "Köfte")).toMatchObject({ quantity: 2, totalKurus: 59_000, leftKurus: 59_000, paid: [] });

    const list = (await http().get("/api/bills").set("Cookie", staff).expect(200)).body as Bills;
    // Totals only: no lines or payments in the list
    expect(list.bills).toEqual([
      {
        checkId,
        tableId: bill.tableId,
        tableName: "Masa 4",
        openedAt: bill.openedAt,
        version: 1,
        totalKurus: 63_000,
        paidKurus: 0,
        remainingKurus: 63_000,
      },
    ]);
  });

  it("is for those who take money only, and only in their own restaurant", async () => {
    const checkId = await order(1, 0);
    for (const role of ["WAITER", "KITCHEN"] as const) {
      const cookie = await loginCookie(app, (await seedMember(app, restaurantId, role, `${role.toLowerCase()}@example.com`)).email);
      await http().get(`/api/checks/${checkId}/bill`).set("Cookie", cookie).expect(403);
      await http().get("/api/bills").set("Cookie", cookie).expect(403);
      await pay(checkId, { version: 1, method: "CARD", amountKurus: KOFTE }, randomUUID(), cookie).expect(403);
    }
    const cashier = await loginCookie(app, (await seedMember(app, restaurantId, "CASHIER", "c@example.com")).email);
    await getBill(checkId, cashier);
    const stranger = await loginCookie(app, (await seedOwner(app, "other@example.com")).email);
    await http().get(`/api/checks/${checkId}/bill`).set("Cookie", stranger).expect(404);
    await pay(checkId, { version: 1, method: "CARD", amountKurus: KOFTE }, randomUUID(), stranger).expect(404);
  });

  it("mixes paying by item, a shared portion and an amount, then closes the table", async () => {
    const checkId = await order(2, 1);
    let bill = await getBill(checkId);
    const kofte = lineOf(bill, "Köfte")?.id;

    // One whole köfte, by card
    let paid = await pay(checkId, {
      version: bill.version,
      method: "CARD",
      amountKurus: KOFTE,
      allocations: [{ orderItemId: kofte, amountKurus: KOFTE, parts: 1, count: 1 }],
    }).expect(200);
    bill = (paid.body as PaymentResult).bill;
    expect(lineOf(bill, "Köfte")).toMatchObject({ paidKurus: KOFTE, leftKurus: KOFTE });
    expect((paid.body as PaymentResult).changeKurus).toBeNull();

    // Half of the other one, in cash with a 200,00 note
    paid = await pay(checkId, {
      version: bill.version,
      method: "CASH",
      amountKurus: 14_750,
      tenderedKurus: 20_000,
      allocations: [{ orderItemId: kofte, amountKurus: 14_750, parts: 2, count: 1 }],
    }).expect(200);
    expect((paid.body as PaymentResult).changeKurus).toBe(5_250);
    bill = (paid.body as PaymentResult).bill;
    expect(lineOf(bill, "Köfte")?.paid).toEqual([
      { amountKurus: KOFTE, parts: 1, count: 1 },
      { amountKurus: 14_750, parts: 2, count: 1 },
    ]);

    // The rest as an amount, tied to no line: still allowed, it is not more than what is left
    expect(bill.remainingKurus).toBe(14_750 + AYRAN);
    await close(checkId).expect(409); // not paid yet
    paid = await pay(checkId, { version: bill.version, method: "CARD", amountKurus: 14_750 + AYRAN }).expect(200);
    bill = (paid.body as PaymentResult).bill;
    expect(bill).toMatchObject({ paidKurus: 63_000, remainingKurus: 0 });
    expect(bill.payments.map((p) => p.amountKurus)).toEqual([KOFTE, 14_750, 18_750]);

    // Paid, but the kitchen's rule still holds: everything served first
    const unserved = await close(checkId).expect(409);
    expect((unserved.body as { message: string }).message).toContain("servis edilmemiş");
    await serveAll();
    await close(checkId).expect(204);
    expect(((await http().get("/api/bills").set("Cookie", staff).expect(200)).body as Bills).bills).toEqual([]);
    expect(await paymentEvents()).toEqual(["PAYMENT_RECORDED", "PAYMENT_RECORDED", "PAYMENT_RECORDED"]);
  });

  it("refuses a payment made against a bill that changed since", async () => {
    const checkId = await order(1, 0);
    const seen = await getBill(checkId);
    // A new order comes in while the cashier types
    await order(0, 1);
    const refused = await pay(checkId, { version: seen.version, method: "CARD", amountKurus: KOFTE }).expect(409);
    expect((refused.body as { message: string }).message).toContain("Hesap bu arada değişti");
    const now = await getBill(checkId);
    expect(now.version).toBe(seen.version + 1);
    await pay(checkId, { version: now.version, method: "CARD", amountKurus: KOFTE }).expect(200);
  });

  it("takes a payment sent twice once, and answers the retry the same way", async () => {
    const checkId = await order(1, 0);
    const { version } = await getBill(checkId);
    const key = randomUUID();
    const body = { version, method: "CASH", amountKurus: KOFTE, tenderedKurus: 30_000 };
    const first = (await pay(checkId, body, key).expect(200)).body as PaymentResult;
    // The answer was lost; the screen sends the same thing again with the old version
    const again = (await pay(checkId, body, key).expect(200)).body as PaymentResult;
    expect(again).toEqual(first);
    expect(first.changeKurus).toBe(500);
    expect(await db.payment.count()).toBe(1);
    expect(await paymentEvents()).toEqual(["PAYMENT_RECORDED"]);
    // The same key for a different payment is a mistake, not a retry
    await pay(checkId, { ...body, amountKurus: 100 }, key).expect(409);
  });

  it("lets only one of two payments made at the same moment through", async () => {
    const checkId = await order(2, 0);
    const { version } = await getBill(checkId);
    const results = await Promise.all(
      [1, 2].map(() => pay(checkId, { version, method: "CARD", amountKurus: 2 * KOFTE })),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await getBill(checkId)).paidKurus).toBe(2 * KOFTE);
  });

  it("refuses payments that don't fit the bill", async () => {
    const checkId = await order(1, 5);
    const first = await getBill(checkId);
    const kofte = lineOf(first, "Köfte")?.id;
    // Half of the köfte is already paid: 14.750 left on it, 34.750 on the table
    const half = { orderItemId: kofte, amountKurus: 14_750, parts: 2, count: 1 };
    const { bill } = (
      await pay(checkId, { version: first.version, method: "CARD", amountKurus: 14_750, allocations: [half] }).expect(200)
    ).body as PaymentResult;
    const v = bill.version;
    const refusals: [object, number, string][] = [
      [{ version: v, method: "CARD", amountKurus: 100_000 }, 409, "kalan hesabından fazla"],
      [
        {
          version: v,
          method: "CARD",
          amountKurus: KOFTE,
          allocations: [{ orderItemId: kofte, amountKurus: KOFTE, parts: 1, count: 1 }],
        },
        409,
        "zaten ödenmiş",
      ],
      [
        {
          version: v,
          method: "CARD",
          amountKurus: 10_000,
          allocations: [{ orderItemId: kofte, amountKurus: 10_000, parts: 2, count: 1 }],
        },
        400,
        "fiyatıyla uyuşmuyor",
      ],
      [
        {
          version: v,
          method: "CARD",
          amountKurus: 14_751,
          allocations: [half],
        },
        400,
        "toplamıyla aynı",
      ],
      [
        {
          version: v,
          method: "CARD",
          amountKurus: KOFTE,
          allocations: [{ orderItemId: randomUUID(), amountKurus: KOFTE, parts: 1, count: 1 }],
        },
        409,
        "bu hesapta yok",
      ],
    ];
    for (const [body, status, message] of refusals) {
      const res = await pay(checkId, body).expect(status);
      expect((res.body as { message: string }).message).toContain(message);
    }
    // Shape errors never reach the bill: change only for cash, never less than the amount, a key
    await pay(checkId, { version: v, method: "CARD", amountKurus: KOFTE, tenderedKurus: 50_000 }).expect(400);
    await pay(checkId, { version: v, method: "CASH", amountKurus: KOFTE, tenderedKurus: 100 }).expect(400);
    await http()
      .post(`/api/checks/${checkId}/payments`)
      .set("Cookie", staff)
      .send({ version: v, method: "CARD", amountKurus: KOFTE })
      .expect(400);
    // Nothing of it was written
    expect(await db.payment.count()).toBe(1);
    expect((await getBill(checkId)).version).toBe(v);
  });

  it("undoes a payment while the table is open, and keeps it on the list", async () => {
    const checkId = await order(1, 0);
    const bill = await getBill(checkId);
    const { paymentId } = (await pay(checkId, { version: bill.version, method: "CARD", amountKurus: KOFTE }).expect(200))
      .body as PaymentResult;

    const undone = (await http().post(`/api/payments/${paymentId}/void`).set("Cookie", staff).expect(200)).body as Bill;
    expect(undone).toMatchObject({ paidKurus: 0, remainingKurus: KOFTE, version: bill.version + 2 });
    expect(undone.payments).toMatchObject([{ id: paymentId, voidedAt: expect.any(String) }]);
    const twice = await http().post(`/api/payments/${paymentId}/void`).set("Cookie", staff).expect(409);
    expect((twice.body as { message: string }).message).toContain("zaten geri alınmış");
    expect(await paymentEvents()).toEqual(["PAYMENT_RECORDED", "PAYMENT_VOIDED"]);

    // Paid again and closed: from now on it is a refund, not an undo
    const again = (await pay(checkId, { version: undone.version, method: "CASH", amountKurus: KOFTE }).expect(200))
      .body as PaymentResult;
    await serveAll();
    await close(checkId).expect(204);
    await http().post(`/api/payments/${again.paymentId}/void`).set("Cookie", staff).expect(409);
    const stranger = await loginCookie(app, (await seedOwner(app, "other@example.com")).email);
    await http().post(`/api/payments/${again.paymentId}/void`).set("Cookie", stranger).expect(404);
  });

  it("won't close a table that paid for an item cancelled afterwards", async () => {
    const checkId = await order(1, 1);
    const bill = await getBill(checkId);
    const ayran = lineOf(bill, "Ayran")?.id;
    await pay(checkId, { version: bill.version, method: "CARD", amountKurus: bill.remainingKurus }).expect(200);
    // The ayran never came: the manager cancels it, the bill is now overpaid
    await http().post("/api/orders/items/status").set("Cookie", staff).send({ status: "VOID", itemIds: [ayran] }).expect(204);
    const after = await getBill(checkId);
    expect(after).toMatchObject({ totalKurus: KOFTE, remainingKurus: -AYRAN, version: bill.version + 2 });
    await serveAll();
    const refused = await close(checkId).expect(409);
    expect((refused.body as { message: string }).message).toContain("fazla ödeme");
  });
});
