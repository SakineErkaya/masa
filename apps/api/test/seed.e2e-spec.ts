import type { INestApplication } from "@nestjs/common";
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
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { ImageStorage } from "../src/shared/storage/image-storage";
import { createTestApp, resetDatabase } from "./helpers";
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
