import type { INestApplication } from "@nestjs/common";
import type { Device, DeviceProfile, Pairing } from "@repo/shared/device";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

describe("kitchen tablets (/api/devices, /api/auth/device)", () => {
  let app: INestApplication;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  let ownerCookie: string;
  const http = () => request(app.getHttpServer());

  const newCode = async (name = "Sıcak tezgâh") =>
    (await http().post("/api/devices/pairings").set("Cookie", ownerCookie).send({ name }).expect(201)).body as Pairing;

  // Pairs a tablet and returns its two cookies as a Cookie header, like a browser would send them
  const pairTablet = async (name?: string) => {
    const { code } = await newCode(name);
    const res = await http().post("/api/auth/device/pair").send({ code }).expect(200);
    const access = getCookie(res, "access_token")!;
    const device = getCookie(res, "device_token")!;
    return { res, profile: res.body as DeviceProfile, access, device, cookie: `access_token=${access.value}; device_token=${device.value}` };
  };

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    owner = await seedOwner(app);
    ownerCookie = await loginCookie(app, owner.email);
  });

  afterAll(async () => {
    await app.close();
  });

  it("pairs a tablet with a one-time code read off the panel", async () => {
    const pairing = await newCode();
    expect(pairing.code).toMatch(/^\d{8}$/);
    expect(new Date(pairing.expiresAt).getTime()).toBeGreaterThan(Date.now() + 9 * 60 * 1000);

    // Typed the way it is shown, with a space
    const spaced = `${pairing.code.slice(0, 4)} ${pairing.code.slice(4)}`;
    const res = await http().post("/api/auth/device/pair").send({ code: spaced }).expect(200);
    expect(res.body).toEqual({
      device: { id: expect.any(String), name: "Sıcak tezgâh" },
      restaurant: { id: owner.restaurant.id, name: owner.restaurant.name },
      role: "KITCHEN",
    });
    // Its own refresh cookie, only sent to /api/auth, never readable by scripts
    const device = getCookie(res, "device_token")!;
    expect(device.raw).toMatch(/HttpOnly/i);
    expect(device.raw).toMatch(/Path=\/api\/auth/);
    expect(getCookie(res, "refresh_token")).toBeUndefined();

    // Only the hash is stored
    const stored = await app.get(SystemPrismaService).devicePairing.findFirstOrThrow();
    expect(stored.codeHash).not.toContain(pairing.code);

    // Single use
    await http().post("/api/auth/device/pair").send({ code: pairing.code }).expect(401);
  });

  it("refuses a wrong, malformed or expired code", async () => {
    await http().post("/api/auth/device/pair").send({ code: "1234567" }).expect(400);
    await http().post("/api/auth/device/pair").send({ code: "12345678" }).expect(401);

    const { code } = await newCode();
    await app.get(SystemPrismaService).devicePairing.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await http().post("/api/auth/device/pair").send({ code }).expect(401);
    expect(res.body.message).toMatch(/süresi dolmuş/);
  });

  it("lets only one of two tablets typing the same code in", async () => {
    const { code } = await newCode();
    const results = await Promise.all([1, 2].map(() => http().post("/api/auth/device/pair").send({ code })));
    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(await app.get(SystemPrismaService).device.count()).toBe(1);
  });

  it("opens the kitchen's routes to a tablet and nothing else", async () => {
    const { cookie } = await pairTablet();
    for (const path of ["/api/kitchen/tickets", "/api/menu", "/api/events?after=0", "/api/auth/device"]) {
      await http().get(path).set("Cookie", cookie).expect(200);
    }
    await http().post("/api/realtime/ticket").set("Cookie", cookie).expect(200);
    await http().post("/api/orders/items/status").set("Cookie", cookie).send({ itemIds: [], status: "READY" }).expect((res) => {
      expect(res.status).not.toBe(403);
    });

    // A person's routes, even ones the kitchen role could use: the token is fine, the place isn't
    for (const path of ["/api/auth/me", "/api/orders", "/api/floor", "/api/devices", "/api/restaurants/current"]) {
      await http().get(path).set("Cookie", cookie).expect(403);
    }
    await http().post("/api/devices/pairings").set("Cookie", cookie).send({ name: "Bir tablet daha" }).expect(403);
  });

  it("rotates the tablet's token on refresh; the old one stops working", async () => {
    const first = await pairTablet();
    const res = await http().post("/api/auth/device/refresh").set("Cookie", `device_token=${first.device.value}`).expect(200);
    expect(res.body.device.id).toBe(first.profile.device.id);
    const next = getCookie(res, "device_token")!;
    expect(next.value).not.toBe(first.device.value);

    await http().post("/api/auth/device/refresh").set("Cookie", `device_token=${first.device.value}`).expect(401);
    await http().post("/api/auth/device/refresh").set("Cookie", `device_token=${next.value}`).expect(200);
    // The device cookie isn't a person's refresh token, and the other way round
    await http().post("/api/auth/refresh").set("Cookie", `refresh_token=${next.value}`).expect(401);
  });

  it("lists the paired tablets and unpairs one from the panel", async () => {
    const tablet = await pairTablet("Bar");
    const list = (await http().get("/api/devices").set("Cookie", ownerCookie).expect(200)).body as { devices: Device[] };
    expect(list.devices).toEqual([
      { id: tablet.profile.device.id, name: "Bar", lastSeenAt: expect.any(String), createdAt: expect.any(String), pairedBy: "Ali" },
    ]);

    await http().delete(`/api/devices/${tablet.profile.device.id}`).set("Cookie", ownerCookie).expect(204);
    await http().delete(`/api/devices/${tablet.profile.device.id}`).set("Cookie", ownerCookie).expect(404);
    // Refresh stops at once, and so does the page load check
    await http().post("/api/auth/device/refresh").set("Cookie", `device_token=${tablet.device.value}`).expect(401);
    await http().get("/api/auth/device").set("Cookie", tablet.cookie).expect(401);
    expect((await http().get("/api/devices").set("Cookie", ownerCookie).expect(200)).body).toEqual({ devices: [] });
  });

  it("unpairs from the tablet itself", async () => {
    const tablet = await pairTablet();
    const res = await http().post("/api/auth/device/logout").set("Cookie", tablet.cookie).expect(204);
    expect(getCookie(res, "device_token")?.raw).toMatch(/Expires=Thu, 01 Jan 1970/);
    await http().post("/api/auth/device/refresh").set("Cookie", `device_token=${tablet.device.value}`).expect(401);
  });

  it("keeps pairing to owners and managers, and keeps tablets to their restaurant", async () => {
    await seedMember(app, owner.restaurant.id, "KITCHEN", "kitchen@example.com");
    const kitchen = await loginCookie(app, "kitchen@example.com");
    await http().post("/api/devices/pairings").set("Cookie", kitchen).send({ name: "x" }).expect(403);
    await http().get("/api/devices").set("Cookie", kitchen).expect(403);

    // Another restaurant's owner can't see or unpair this tablet
    const tablet = await pairTablet();
    const other = await seedOwner(app, "other@example.com");
    const otherCookie = await loginCookie(app, other.email);
    expect((await http().get("/api/devices").set("Cookie", otherCookie).expect(200)).body).toEqual({ devices: [] });
    await http().delete(`/api/devices/${tablet.profile.device.id}`).set("Cookie", otherCookie).expect(404);
  });

  it("caps the open codes of a restaurant", async () => {
    for (let i = 0; i < 5; i++) await newCode();
    await http().post("/api/devices/pairings").set("Cookie", ownerCookie).send({ name: "x" }).expect(409);
  });
});
