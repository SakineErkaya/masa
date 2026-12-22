import type { INestApplication } from "@nestjs/common";
import type { SalesReport } from "@repo/shared/reporting";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DEMO_AREAS,
  DEMO_MENU,
  DEMO_MODIFIER_GROUPS,
  DEMO_PASSWORD,
  DEMO_PHOTOS,
  DEMO_STAFF,
  DEMO_TABLES,
  seedDemo,
} from "../prisma/demo-data";
import { HISTORY_DAYS, seedDemoHistory } from "../prisma/demo-history";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { ImageStorage } from "../src/shared/storage/image-storage";
import { analyzeDatabase, createTestApp, loginCookie, resetDatabase } from "./helpers";
import type { MemoryImageStorage } from "./memory-image-storage";

describe("demo seed", () => {
  let app: INestApplication;
  let prisma: SystemPrismaService;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(SystemPrismaService);
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
  });

  it("is idempotent: running twice does not duplicate anything", async () => {
    const storage = app.get<MemoryImageStorage>(ImageStorage);
    await seedDemo(prisma, storage);
    await seedDemo(prisma, storage);
    expect(await prisma.restaurant.count()).toBe(1);
    expect(await prisma.user.count()).toBe(DEMO_STAFF.length);
    expect(await prisma.membership.count()).toBe(DEMO_STAFF.length);
    const itemCount = DEMO_MENU.flatMap((c) => c.items).length;
    expect(await prisma.category.count()).toBe(DEMO_MENU.length);
    expect(await prisma.menuItem.count()).toBe(itemCount);
    expect(await prisma.priceHistory.count({ where: { validTo: null } })).toBe(itemCount);
    expect(await prisma.modifierGroup.count()).toBe(DEMO_MODIFIER_GROUPS.length);
    expect(await prisma.modifier.count()).toBe(DEMO_MODIFIER_GROUPS.flatMap((g) => g.modifiers).length);
    // The seed skips item names it can't find, so a typo in DEMO_MODIFIER_GROUPS shows up here
    expect(await prisma.menuItemModifierGroup.count()).toBe(DEMO_MODIFIER_GROUPS.flatMap((g) => g.items).length);
    expect(await prisma.table.count()).toBe(DEMO_TABLES.length);
    // Every demo table is on a plan; a code typo in DEMO_AREAS would leave one off
    expect(await prisma.area.count()).toBe(DEMO_AREAS.length);
    expect(await prisma.table.count({ where: { x: { not: null } } })).toBe(DEMO_TABLES.length);
    // Same for DEMO_PHOTOS; two files (full and thumbnail) per photo
    const photoCount = Object.keys(DEMO_PHOTOS).length;
    expect(await prisma.menuItem.count({ where: { imageKey: { not: null } } })).toBe(photoCount);
    expect(storage.files.size).toBe(photoCount * 2);
    await analyzeDatabase();
    // Two seed runs: five password hashes each, and two months of tables the first time
  }, 30_000);

  it("fills two months of closed tables once, and the dashboard reads them", async () => {
    const checks = await prisma.check.count({ where: { status: "CLOSED" } });
    expect(checks).toBeGreaterThan(HISTORY_DAYS * 10);
    // The run in the first test was the second one: nothing was added twice
    const { historyDays } = await seedDemo(prisma, app.get<MemoryImageStorage>(ImageStorage));
    expect(historyDays).toBe(0);
    expect(await prisma.check.count({ where: { status: "CLOSED" } })).toBe(checks);
    // Every portion paid in full, as the cash desk would have it
    const [paid] = await prisma.$queryRaw<{ items: bigint; allocated: bigint; payments: bigint }[]>`
      SELECT (SELECT SUM("unitPriceKurus"::bigint * "quantity") FROM "OrderItem") AS items,
             (SELECT SUM("amountKurus")::bigint FROM "PaymentAllocation") AS allocated,
             (SELECT SUM("amountKurus")::bigint FROM "Payment") AS payments`;
    expect(Number(paid?.allocated)).toBe(Number(paid?.items));
    expect(Number(paid?.payments)).toBe(Number(paid?.items));

    const cookie = await loginCookie(app, "owner@demo.masa.app", DEMO_PASSWORD);
    const report = (await request(app.getHttpServer()).get("/api/reports/sales").set("Cookie", cookie).expect(200)).body as SalesReport;
    expect(report.days.every((day) => day.checkCount > 0 && day.revenueKurus > 0)).toBe(true);
    expect(report.topItems).toHaveLength(5);
    expect(report.paymentMethods.map((method) => method.method).sort()).toEqual(["CARD", "CASH"]);
    expect(report.prepTime.medianMinutes).toBeGreaterThan(0);
    // Logging in hashes a password; the report reads two months of tables
  }, 15_000);

  it("fills a day that only has a table closed by hand", async () => {
    const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { slug: "demo" } });
    const table = await prisma.table.findFirstOrThrow({ where: { restaurantId: restaurant.id } });
    await prisma.check.create({ data: { restaurantId: restaurant.id, tableId: table.id, joinCode: "1234", status: "CLOSED", closedAt: new Date() } });
    const before = await prisma.check.count({ where: { status: "CLOSED" } });
    // Run as tomorrow: today is the one new day, though it already has a closed table
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    expect(await seedDemoHistory(prisma, restaurant.id, tomorrow)).toBe(1);
    expect(await prisma.check.count({ where: { status: "CLOSED" } })).toBeGreaterThan(before + 10);
  }, 15_000);

  it.each(DEMO_STAFF)("lets $email log in as $role", async ({ email, role }) => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email, password: DEMO_PASSWORD })
      .expect(200);
    expect(res.body.role).toBe(role);
    expect(res.body.restaurant.name).toBe("Lezzet Durağı");
  });
});
