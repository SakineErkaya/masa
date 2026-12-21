import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, resetDatabase, seedOwner } from "./helpers";
import { TEST_PROXY_SECRET } from "./test-database";

describe("rate limits", () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  // What the web app's /api proxy adds to every request
  const fromVisitor = (ip: string, secret = TEST_PROXY_SECRET) => ({
    "x-masa-client-ip": ip,
    "x-masa-proxy-secret": secret,
  });

  beforeAll(async () => {
    app = await createTestApp();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await resetDatabase();
  });

  it("stops password guessing on one account, but not the account's neighbours", async () => {
    const { email, password } = await seedOwner(app);
    await seedOwner(app, "other@example.com");
    // Ten wrong tries in fifteen minutes, from ten different addresses
    for (let i = 0; i < 10; i++) {
      await http().post("/api/auth/login").set(fromVisitor(`85.0.0.${i}`)).send({ email, password: "wrong-one" }).expect(401);
    }
    const refused = await http().post("/api/auth/login").set(fromVisitor("85.0.0.99")).send({ email, password }).expect(429);
    expect(Number(refused.headers["retry-after"])).toBeGreaterThan(800);
    expect((refused.body as { message: string }).message).toMatch(/^Çok fazla deneme\. \d+ dakika sonra/);
    // The same e-mail typed differently is the same account
    await http().post("/api/auth/login").send({ email: ` ${email.toUpperCase()} `, password }).expect(429);
    await http().post("/api/auth/login").send({ email: "other@example.com", password: "secret123" }).expect(200);
  });

  describe("who the visitor is", () => {
    const register = (n: number, headers: Record<string, string>) =>
      http()
        .post("/api/auth/register")
        .set(headers)
        .send({ name: "Ali", email: `new${n}@example.com`, password: "secret123", restaurantName: `Lokanta ${n}` });

    it("counts each visitor the web proxy names", async () => {
      for (let n = 0; n < 5; n++) await register(n, fromVisitor("85.1.1.1")).expect(201);
      await register(5, fromVisitor("85.1.1.1")).expect(429);
      await register(6, fromVisitor("85.2.2.2")).expect(201);
    });

    it("doesn't believe a visitor IP without the shared secret", async () => {
      // Someone calling the API directly, a new made-up address each time: all one visitor
      for (let n = 0; n < 5; n++) await register(n, fromVisitor(`9.9.9.${n}`, "guessed")).expect(201);
      await register(5, fromVisitor("9.9.9.200", "guessed")).expect(429);
      await register(6, { "x-masa-client-ip": "9.9.9.201" }).expect(429);
    });
  });

  it("counts a guest's orders per phone", async () => {
    const order = (phone: string) =>
      http()
        .post("/api/public/restaurants/nowhere/tables/nothing/orders")
        .set("Cookie", `guest_token=${phone}`)
        .send({});
    // Refused for other reasons, but still counted: a limit must hold for requests that fail
    for (let i = 0; i < 10; i++) expect((await order("phone-a")).status).not.toBe(429);
    await order("phone-a").expect(429);
    expect((await order("phone-b")).status).not.toBe(429);
  });

  it("leaves routes without a limit alone", async () => {
    for (let i = 0; i < 70; i++) await http().get("/api/health").expect(200);
  });
});
