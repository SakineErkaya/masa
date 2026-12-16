import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, resetDatabase, seedOwner } from "./helpers";

describe("GET /api/public/restaurants/:slug/tables/:code", () => {
  let app: INestApplication;
  let prisma: SystemPrismaService;
  let restaurant: { id: string; slug: string };
  const getTable = (code: string, slug = restaurant.slug) =>
    request(app.getHttpServer()).get(`/api/public/restaurants/${slug}/tables/${code}`);

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(SystemPrismaService);
  });

  beforeEach(async () => {
    await resetDatabase();
    ({ restaurant } = await seedOwner(app));
    await prisma.table.create({ data: { restaurantId: restaurant.id, name: "Masa 7", code: "code-of-seven" } });
  });

  afterAll(async () => {
    await app.close();
  });

  it("tells a guest which table the QR belongs to, and nothing more", async () => {
    const res = await getTable("code-of-seven").expect(200);
    expect(res.body).toEqual({ name: "Masa 7" });
  });

  it("doesn't know another restaurant's codes", async () => {
    const other = await seedOwner(app, "other@example.com");
    await getTable("code-of-seven", other.restaurant.slug).expect(404);
  });

  it("stops accepting the code of an archived table", async () => {
    await prisma.table.updateMany({ data: { archivedAt: new Date() } });
    await getTable("code-of-seven").expect(404);
  });

  it.each(["unknown-code", "7", "a%00bcdefgh"])("answers 404 for the code %s", async (code) => {
    await getTable(code).expect(404);
  });

  it("keeps active names unique, but lets an archived name be used again", async () => {
    const again = { restaurantId: restaurant.id, name: "Masa 7", code: "another-code" };
    await expect(prisma.table.create({ data: again })).rejects.toThrow(/Unique constraint/);
    await prisma.table.updateMany({ data: { archivedAt: new Date() } });
    await prisma.table.create({ data: again });
  });
});
