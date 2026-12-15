import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEMO_MENU, DEMO_MODIFIER_GROUPS, DEMO_PASSWORD, DEMO_STAFF, seedDemo } from "../prisma/demo-data";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, resetDatabase } from "./helpers";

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
    await seedDemo(prisma);
    await seedDemo(prisma);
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
  });

  it.each(DEMO_STAFF)("lets $email log in as $role", async ({ email, role }) => {
    const res = await request(app.getHttpServer())
      .post("/api/auth/login")
      .send({ email, password: DEMO_PASSWORD })
      .expect(200);
    expect(res.body.role).toBe(role);
    expect(res.body.restaurant.name).toBe("Lezzet Durağı");
  });
});
