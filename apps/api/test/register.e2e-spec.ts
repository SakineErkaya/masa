import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, resetDatabase } from "./helpers";

describe("POST /auth/register", () => {
  let app: INestApplication;
  const register = (overrides: Record<string, string> = {}) =>
    request(app.getHttpServer())
      .post("/api/auth/register")
      .send({ name: "Ayşe", email: "ayse@example.com", password: "secret123", restaurantName: "Lezzet Durağı", ...overrides });

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates user, restaurant and OWNER membership, then signs in", async () => {
    const res = await register().expect(201);
    expect(res.body).toMatchObject({
      user: { name: "Ayşe", email: "ayse@example.com" },
      restaurant: { name: "Lezzet Durağı" },
      role: "OWNER",
    });

    const access = getCookie(res, "access_token");
    const me = await request(app.getHttpServer()).get("/api/auth/me").set("Cookie", `access_token=${access?.value}`).expect(200);
    expect(me.body.restaurant.id).toBe(res.body.restaurant.id);

    const restaurant = await app.get(SystemPrismaService).restaurant.findUniqueOrThrow({ where: { id: res.body.restaurant.id } });
    expect(restaurant.slug).toBe("lezzet-duragi");
  });

  it("returns 409 for an email that is already registered, ignoring case", async () => {
    await register().expect(201);
    await register({ email: "  AYSE@Example.com " }).expect(409);
  });

  it("gives restaurants with the same name different slugs", async () => {
    await register().expect(201);
    await register({ email: "other@example.com" }).expect(201);
    const slugs = (await app.get(SystemPrismaService).restaurant.findMany()).map((r) => r.slug).sort();
    expect(slugs[0]).toBe("lezzet-duragi");
    expect(slugs[1]).toMatch(/^lezzet-duragi-[a-z0-9]{4}$/);
  });

  it("handles two simultaneous signups with one email: one wins, nothing half-written", async () => {
    const results = await Promise.all([register(), register()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);

    const prisma = app.get(SystemPrismaService);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.restaurant.count()).toBe(1);
    expect(await prisma.membership.count()).toBe(1);
  });
});
