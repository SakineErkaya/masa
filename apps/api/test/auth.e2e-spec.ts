import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, resetDatabase, seedOwner } from "./helpers";

describe("auth", () => {
  let app: INestApplication;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  const http = () => request(app.getHttpServer());
  const login = (email = owner.email, password = owner.password) =>
    http().post("/api/auth/login").send({ email, password });

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    owner = await seedOwner(app);
  });

  afterAll(async () => {
    await app.close();
  });

  describe("POST /auth/login", () => {
    it("sets httpOnly cookies and returns the profile, never a token", async () => {
      const res = await login().expect(200);

      expect(res.body).toEqual({
        user: { id: owner.user.id, name: "Ali", email: owner.email },
        restaurant: { id: owner.restaurant.id, name: "Lezzet Durağı" },
        role: "OWNER",
      });
      const access = getCookie(res, "access_token");
      const refresh = getCookie(res, "refresh_token");
      expect(access?.raw).toMatch(/HttpOnly/);
      expect(access?.raw).toMatch(/SameSite=Lax/);
      expect(access?.raw).toMatch(/Path=\/(;|$)/);
      expect(refresh?.raw).toMatch(/Path=\/api\/auth(;|$)/);
      expect(JSON.stringify(res.body)).not.toContain(access?.value);
    });

    it("treats the email case-insensitively", async () => {
      await login("  OWNER@Example.COM ").expect(200);
    });

    it("gives the same answer for an unknown email and a wrong password", async () => {
      const unknown = await login("nobody@example.com").expect(401);
      const wrong = await login(owner.email, "wrong-password").expect(401);
      expect(unknown.body).toEqual(wrong.body);
      expect(getCookie(wrong, "access_token")).toBeUndefined();
    });

    it("returns 403 when the user has no membership", async () => {
      await app.get(SystemPrismaService).membership.deleteMany();
      await login().expect(403);
    });

    it("rejects invalid input with 400", async () => {
      await login("not-an-email").expect(400);
    });
  });

  describe("GET /auth/me", () => {
    it("returns 401 without a cookie", async () => {
      await http().get("/api/auth/me").expect(401);
    });

    it("returns the profile with a valid access cookie", async () => {
      const access = getCookie(await login(), "access_token");
      const res = await http().get("/api/auth/me").set("Cookie", `access_token=${access?.value}`).expect(200);
      expect(res.body.role).toBe("OWNER");
    });

    it('rejects an unsigned "alg: none" token', async () => {
      const encode = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const forged = `${encode({ alg: "none", typ: "JWT" })}.${encode({
        sub: owner.user.id,
        type: "user",
        restaurantId: owner.restaurant.id,
        role: "OWNER",
      })}.`;
      await http().get("/api/auth/me").set("Cookie", `access_token=${forged}`).expect(401);
    });
  });

  describe("POST /auth/refresh", () => {
    const refresh = (token: string | undefined) =>
      http().post("/api/auth/refresh").set("Cookie", `refresh_token=${token}`);

    it("rotates: returns a new refresh token and a new access token", async () => {
      const first = getCookie(await login(), "refresh_token");
      const res = await refresh(first?.value).expect(200);
      const second = getCookie(res, "refresh_token");
      expect(second?.value).toBeDefined();
      expect(second?.value).not.toBe(first?.value);
      expect(getCookie(res, "access_token")).toBeDefined();
    });

    it("treats reuse of a rotated token as theft and revokes the whole family", async () => {
      const first = getCookie(await login(), "refresh_token");
      const second = getCookie(await refresh(first?.value).expect(200), "refresh_token");

      await refresh(first?.value).expect(401); // stolen copy replayed
      await refresh(second?.value).expect(401); // legitimate holder is logged out too
    });

    it("returns 401 without a cookie or with an unknown token", async () => {
      await http().post("/api/auth/refresh").expect(401);
      await refresh("made-up-token").expect(401);
    });
  });

  describe("POST /auth/logout", () => {
    it("clears cookies and revokes the session", async () => {
      const token = getCookie(await login(), "refresh_token");
      const res = await http().post("/api/auth/logout").set("Cookie", `refresh_token=${token?.value}`).expect(204);

      expect(getCookie(res, "access_token")?.raw).toMatch(/Expires=Thu, 01 Jan 1970/);
      expect(getCookie(res, "refresh_token")?.raw).toMatch(/Path=\/api\/auth(;|$)/);
      await http().post("/api/auth/refresh").set("Cookie", `refresh_token=${token?.value}`).expect(401);
    });

    it("succeeds even without a session", async () => {
      await http().post("/api/auth/logout").expect(204);
    });
  });
});
