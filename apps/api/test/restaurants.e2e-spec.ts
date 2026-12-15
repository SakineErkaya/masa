import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

describe("/api/restaurants/current", () => {
  let app: INestApplication;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    owner = await seedOwner(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("is protected by the global guard (no @UseGuards on the controller)", async () => {
    await http().get("/api/restaurants/current").expect(401);
  });

  it("lets any member read their own restaurant", async () => {
    const waiter = await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com");
    const res = await http().get("/api/restaurants/current").set("Cookie", await loginCookie(app, waiter.email)).expect(200);
    expect(res.body).toMatchObject({ id: owner.restaurant.id, name: "Lezzet Durağı", currency: "TRY" });
  });

  it("lets OWNER and MANAGER rename the restaurant", async () => {
    const manager = await seedMember(app, owner.restaurant.id, "MANAGER", "manager@example.com");
    await http().patch("/api/restaurants/current").set("Cookie", await loginCookie(app, owner.email)).send({ name: "Yeni Ad" }).expect(200);
    const res = await http()
      .patch("/api/restaurants/current")
      .set("Cookie", await loginCookie(app, manager.email))
      .send({ name: "  Müdür Adı  " })
      .expect(200);
    expect(res.body.name).toBe("Müdür Adı");
  });

  it("forbids other roles from renaming (403) and leaves the name unchanged", async () => {
    const waiter = await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com");
    const cookie = await loginCookie(app, waiter.email);
    await http().patch("/api/restaurants/current").set("Cookie", cookie).send({ name: "Hacked" }).expect(403);
    const res = await http().get("/api/restaurants/current").set("Cookie", cookie).expect(200);
    expect(res.body.name).toBe("Lezzet Durağı");
  });

  it("validates the new name", async () => {
    await http().patch("/api/restaurants/current").set("Cookie", await loginCookie(app, owner.email)).send({ name: "x" }).expect(400);
  });
});
