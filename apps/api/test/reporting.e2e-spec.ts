import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { SalesReport } from "@repo/shared/reporting";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

const ZONE = "Europe/Istanbul";
const DAY_MS = 24 * 60 * 60 * 1000;
// The restaurant's calendar day `daysAgo` before today, as the report names it
const localDate = (daysAgo: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(Date.now() - daysAgo * DAY_MS));
// A moment on a local day: Istanbul is UTC+3 all year
const at = (date: string, time: string) => new Date(`${date}T${time}+03:00`);

describe("reporting", () => {
  let app: INestApplication;
  let db: SystemPrismaService;
  let restaurantId: string;
  let owner: string;
  let tableId: string;
  let soupId: string;
  let kebabId: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(SystemPrismaService);
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase();
    const seeded = await seedOwner(app);
    restaurantId = seeded.restaurant.id;
    owner = await loginCookie(app, seeded.email);
    ({ tableId, soupId, kebabId } = await seedMenu(restaurantId));
  });

  async function seedMenu(restaurant: string) {
    const table = await db.table.create({ data: { restaurantId: restaurant, name: "Masa 1", code: `t-${randomUUID()}` } });
    const category = await db.category.create({ data: { restaurantId: restaurant, name: "Yemek" } });
    const item = (name: string, priceKurus: number) =>
      db.menuItem.create({ data: { restaurantId: restaurant, categoryId: category.id, name, priceKurus, vatRate: 10, station: "HOT" } });
    return { tableId: table.id, soupId: (await item("Mercimek", 14_000)).id, kebabId: (await item("Adana", 42_000)).id };
  }

  type Line = { itemId: string; name?: string; price: number; quantity: number; isVoid?: boolean; readyAfterMin?: number };
  // A check with one approved order of these lines; closed at `closedAt`, or still open
  async function check(lines: Line[], closedAt: Date | null, opts: { restaurant?: string; table?: string; decidedAt?: Date } = {}) {
    const restaurant = opts.restaurant ?? restaurantId;
    const table = opts.table ?? tableId;
    const created = await db.check.create({
      data: {
        restaurantId: restaurant,
        tableId: table,
        joinCode: "1234",
        status: closedAt ? "CLOSED" : "OPEN",
        closedAt,
      },
    });
    const session = await db.guestSession.create({ data: { restaurantId: restaurant, tableId: table, checkId: created.id, tokenHash: randomUUID() } });
    const decidedAt = opts.decidedAt ?? new Date((closedAt ?? new Date()).getTime() - 60 * 60 * 1000);
    const order = await db.order.create({
      data: {
        restaurantId: restaurant,
        tableId: table,
        checkId: created.id,
        guestSessionId: session.id,
        idempotencyKey: randomUUID(),
        status: "ACCEPTED",
        decidedAt,
      },
    });
    await db.orderItem.createMany({
      data: lines.map((line, position) => ({
        restaurantId: restaurant,
        orderId: order.id,
        menuItemId: line.itemId,
        name: line.name ?? "Yemek",
        unitPriceKurus: line.price,
        vatRate: 10,
        station: "HOT" as const,
        quantity: line.quantity,
        position,
        status: line.isVoid ? ("VOID" as const) : ("SERVED" as const),
        readyAt: line.readyAfterMin === undefined ? null : new Date(decidedAt.getTime() + line.readyAfterMin * 60_000),
      })),
    });
    return created.id;
  }
  const report = async (as = owner) => (await request(app.getHttpServer()).get("/api/reports/sales").set("Cookie", as).expect(200)).body as SalesReport;

  it("answers every day, empty ones as zero, ending yesterday", async () => {
    const { days, today, topItems, paymentMethods, prepTime } = await report();
    expect(days).toHaveLength(60);
    expect(days[0]?.date).toBe(localDate(60));
    expect(days.at(-1)?.date).toBe(localDate(1));
    expect(days.every((day) => day.revenueKurus === 0 && day.checkCount === 0)).toBe(true);
    expect(today).toEqual({ date: localDate(0), revenueKurus: 0, checkCount: 0, openCheckCount: 0, openTotalKurus: 0 });
    expect({ topItems, paymentMethods, prepTime }).toEqual({ topItems: [], paymentMethods: [], prepTime: { medianMinutes: null, itemCount: 0 } });
  });

  it("puts a check on the restaurant's day it closed, around midnight too", async () => {
    // 23:30 in Istanbul is still yesterday, though it is 20:30 UTC
    await check([{ itemId: soupId, price: 14_000, quantity: 2 }], at(localDate(1), "23:30:00"));
    // 00:30 in Istanbul is today, though it is yesterday 21:30 UTC
    await check([{ itemId: kebabId, price: 42_000, quantity: 1 }], at(localDate(0), "00:30:00"));
    // Older than the report: left out
    await check([{ itemId: soupId, price: 14_000, quantity: 1 }], at(localDate(61), "12:00:00"));

    const { days, today } = await report();
    expect(days.at(-1)).toEqual({ date: localDate(1), revenueKurus: 28_000, checkCount: 1 });
    expect(days.reduce((sum, day) => sum + day.checkCount, 0)).toBe(1);
    expect(today).toMatchObject({ revenueKurus: 42_000, checkCount: 1 });
  });

  it("counts approved, uncancelled lines, and shows what the open tables hold", async () => {
    await check(
      [
        { itemId: soupId, price: 14_000, quantity: 2 },
        { itemId: kebabId, price: 42_000, quantity: 1, isVoid: true },
      ],
      at(localDate(2), "13:00:00"),
    );
    const open = await check([{ itemId: kebabId, price: 42_000, quantity: 2 }], null);
    // A waiting order isn't on the bill yet
    const session = await db.guestSession.findFirstOrThrow({ where: { checkId: open } });
    await db.order.create({
      data: { restaurantId, tableId, guestSessionId: session.id, idempotencyKey: randomUUID(), status: "PENDING" },
    });

    const { days, today } = await report();
    expect(days.find((day) => day.date === localDate(2))).toEqual({ date: localDate(2), revenueKurus: 28_000, checkCount: 1 });
    expect(today).toMatchObject({ revenueKurus: 0, checkCount: 0, openCheckCount: 1, openTotalKurus: 84_000 });
  });

  it("lists the best sellers of the 30 days before today under their newest name", async () => {
    await check([{ itemId: soupId, name: "Çorba", price: 12_000, quantity: 3 }], at(localDate(20), "13:00:00"));
    await check(
      [
        { itemId: soupId, name: "Mercimek", price: 14_000, quantity: 1 },
        { itemId: kebabId, name: "Adana", price: 42_000, quantity: 2 },
        { itemId: kebabId, name: "Adana", price: 42_000, quantity: 5, isVoid: true },
      ],
      at(localDate(3), "13:00:00"),
    );
    // Outside the 30 full days before today: a month ago, and today (the Bugün card has it)
    await check([{ itemId: kebabId, name: "Adana", price: 42_000, quantity: 9 }], at(localDate(31), "13:00:00"));
    await check([{ itemId: kebabId, name: "Adana", price: 42_000, quantity: 9 }], new Date());

    expect((await report()).topItems).toEqual([
      { menuItemId: soupId, name: "Mercimek", quantity: 4, revenueKurus: 50_000 },
      { menuItemId: kebabId, name: "Adana", quantity: 2, revenueKurus: 84_000 },
    ]);
  });

  it("adds up payments by method, voided ones left out, change not counted", async () => {
    const checkId = await check([{ itemId: kebabId, price: 42_000, quantity: 3 }], at(localDate(1), "13:00:00"));
    const pay = (method: "CASH" | "CARD", amountKurus: number, extra: object = {}) =>
      db.payment.create({ data: { restaurantId, checkId, method, amountKurus, idempotencyKey: randomUUID(), createdAt: at(localDate(1), "12:59:00"), ...extra } });
    await pay("CASH", 30_000, { tenderedKurus: 50_000 });
    await pay("CARD", 96_000);
    await pay("CARD", 10_000, { voidedAt: new Date() });
    await pay("CASH", 20_000, { createdAt: new Date() }); // today: not in the 30 days before it

    expect((await report()).paymentMethods).toEqual([
      { method: "CARD", amountKurus: 96_000, count: 1 },
      { method: "CASH", amountKurus: 30_000, count: 1 },
    ]);
  });

  it("gives the middle preparation time, so one forgotten dish doesn't pull it", async () => {
    await check(
      [
        { itemId: soupId, price: 14_000, quantity: 1, readyAfterMin: 8 },
        { itemId: soupId, price: 14_000, quantity: 1, readyAfterMin: 12 },
        { itemId: kebabId, price: 42_000, quantity: 1, readyAfterMin: 15 },
        { itemId: kebabId, price: 42_000, quantity: 1, readyAfterMin: 240 },
        { itemId: kebabId, price: 42_000, quantity: 1 },
      ],
      null,
      { decidedAt: new Date(Date.now() - 5 * 60 * 60 * 1000) },
    );
    expect((await report()).prepTime).toEqual({ medianMinutes: 13.5, itemCount: 4 });
  });

  it("is for the owner and the manager, and shows only their restaurant", async () => {
    await check([{ itemId: soupId, price: 14_000, quantity: 1 }], at(localDate(1), "13:00:00"));
    for (const role of ["WAITER", "CASHIER", "KITCHEN"] as const) {
      const cookie = await loginCookie(app, (await seedMember(app, restaurantId, role, `${role.toLowerCase()}@example.com`)).email);
      await request(app.getHttpServer()).get("/api/reports/sales").set("Cookie", cookie).expect(403);
    }
    const manager = await loginCookie(app, (await seedMember(app, restaurantId, "MANAGER", "manager@example.com")).email);
    expect((await report(manager)).days.at(-1)?.checkCount).toBe(1);

    const other = await seedOwner(app, "other@example.com");
    const otherCookie = await loginCookie(app, other.email);
    const otherMenu = await seedMenu(other.restaurant.id);
    await check([{ itemId: otherMenu.soupId, price: 99_000, quantity: 1 }], at(localDate(1), "13:00:00"), {
      restaurant: other.restaurant.id,
      table: otherMenu.tableId,
    });
    expect((await report()).days.at(-1)?.revenueKurus).toBe(14_000);
    expect((await report(otherCookie)).days.at(-1)?.revenueKurus).toBe(99_000);
  });
});
