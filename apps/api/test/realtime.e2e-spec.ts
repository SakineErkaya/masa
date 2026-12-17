import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { INestApplication } from "@nestjs/common";
import type { GuestTableState } from "@repo/shared/ordering";
import type { MissedEvents, RealtimeEvent, RealtimeTicket } from "@repo/shared/realtime";
import { io, type Socket } from "socket.io-client";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RealtimeGateway } from "../src/modules/realtime/realtime.gateway";
import { TicketService } from "../src/modules/realtime/ticket.service";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

// A real Socket.IO client against the running app
type Listener = { socket: Socket; received: { name: string; data: unknown }[]; next: (name: string) => Promise<unknown> };

describe("live updates", () => {
  let app: INestApplication;
  let db: SystemPrismaService;
  let url: string;
  let restaurantId: string;
  let slug: string;
  let staff: string;
  let soupId: string;
  const sockets: Socket[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(SystemPrismaService);
    await app.listen(0);
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await app.close();
  });
  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.close();
  });
  beforeEach(async () => {
    await resetDatabase();
    const owner = await seedOwner(app);
    restaurantId = owner.restaurant.id;
    slug = owner.restaurant.slug;
    staff = await loginCookie(app, owner.email);
    for (const [name, code] of [["Masa 7", "table-seven"], ["Masa 8", "table-eight"]] as const) {
      await db.table.create({ data: { restaurantId, name, code } });
    }
    const category = await db.category.create({ data: { restaurantId, name: "Çorbalar" } });
    soupId = (
      await db.menuItem.create({
        data: { restaurantId, categoryId: category.id, name: "Mercimek", priceKurus: 14_000, vatRate: 10, station: "HOT" },
      })
    ).id;
  });

  const tableBase = (code: string) => `/api/public/restaurants/${slug}/tables/${code}`;

  // Opens a connection and records everything it hears from the very first moment
  function listen(ticket: string, server = url): Promise<Listener> {
    const socket = io(server, { auth: { ticket }, transports: ["websocket"], reconnection: false, forceNew: true });
    sockets.push(socket);
    const received: Listener["received"] = [];
    // Messages not handed out by next() yet: one may arrive before the test asks for it
    const unread: Listener["received"] = [];
    const waiting: { name: string; resolve: (data: unknown) => void }[] = [];
    socket.onAny((name: string, data: unknown) => {
      received.push({ name, data });
      const index = waiting.findIndex((w) => w.name === name);
      if (index >= 0) waiting.splice(index, 1)[0]?.resolve(data);
      else unread.push({ name, data });
    });
    const next = (name: string) =>
      new Promise<unknown>((resolve, reject) => {
        const index = unread.findIndex((m) => m.name === name);
        if (index >= 0) return resolve(unread.splice(index, 1)[0]?.data);
        const timer = setTimeout(() => reject(new Error(`no "${name}" within 2 s`)), 2_000);
        waiting.push({ name, resolve: (data) => (clearTimeout(timer), resolve(data)) });
      });
    return new Promise((resolve, reject) => {
      socket.once("connect", () => resolve({ socket, received, next }));
      socket.once("connect_error", reject);
    });
  }
  const staffTicket = async (cookie = staff) =>
    ((await http().post("/api/realtime/ticket").set("Cookie", cookie).expect(200)).body as RealtimeTicket).ticket;

  async function phoneAt(code: string) {
    const base = tableBase(code);
    const started = await http().post(`${base}/session`).expect(200);
    const cookie = `guest_token=${getCookie(started, "guest_token")?.value}`;
    return {
      cookie,
      ticket: async () => ((await http().post(`${base}/ticket`).set("Cookie", cookie).expect(200)).body as RealtimeTicket).ticket,
      order: async () =>
        (
          (
            await http()
              .post(`${base}/orders`)
              .set("Cookie", cookie)
              .set("Idempotency-Key", randomUUID())
              .send({ lines: [{ itemId: soupId, modifierIds: [], quantity: 1 }], expectedTotalKurus: 14_000 })
              .expect(200)
          ).body as GuestTableState
        ).orders[0]?.id,
    };
  }
  const tableId = async (code: string) => (await db.table.findFirstOrThrow({ where: { code } })).id;
  // Lets in-flight messages arrive before checking that something did NOT arrive
  const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

  it("greets staff with where the log stands, then tells every change", async () => {
    const screen = await listen(await staffTicket());
    expect(await screen.next("hello")).toEqual({ seq: 0 });

    const phone = await phoneAt("table-seven");
    const orderId = await phone.order();
    const event = (await screen.next("event")) as RealtimeEvent;
    expect(event).toEqual({ seq: 1, type: "ORDER_PLACED", tableId: await tableId("table-seven"), payload: { orderId } });
  });

  it("tells a phone only about its own table", async () => {
    const seven = await phoneAt("table-seven");
    const eight = await phoneAt("table-eight");
    const screen = await listen(await seven.ticket());

    await eight.order();
    const own = await seven.order();
    expect(await screen.next("event")).toMatchObject({ type: "ORDER_PLACED", payload: { orderId: own } });
    await settle();
    // No greeting either: the numbers of other tables are none of its business
    expect(screen.received.map((m) => m.name)).toEqual(["event"]);
  });

  // A lost event leaves no trace on the screen; the heartbeat's number reveals it
  it("repeats the current number to staff on every heartbeat", async () => {
    const screen = await listen(await staffTicket());
    await screen.next("hello");
    await (await phoneAt("table-seven")).order();
    // Called directly instead of waiting 30 seconds (bracket access reaches the private method)
    await app.get(RealtimeGateway)["beat"]();
    expect(await screen.next("seq")).toEqual({ seq: 1 });
  });

  it("tells nothing to another restaurant's staff", async () => {
    const other = await db.restaurant.create({ data: { name: "Öteki", slug: "oteki" } });
    const { email } = await seedMember(app, other.id, "WAITER", "other@example.com");
    const screen = await listen(await staffTicket(await loginCookie(app, email)));
    await screen.next("hello");

    await (await phoneAt("table-seven")).order();
    await settle();
    expect(screen.received.map((m) => m.name)).toEqual(["hello"]);
  });

  // Two API servers sharing Redis, as on Railway with more than one instance
  it("reaches screens connected to another API server", async () => {
    const other = await createTestApp();
    try {
      await other.listen(0);
      const otherUrl = `http://127.0.0.1:${(other.getHttpServer().address() as AddressInfo).port}`;
      const screen = await listen(await staffTicket(), otherUrl);
      await screen.next("hello");
      // Sent to the first server; the screen listens on the second
      const orderId = await (await phoneAt("table-seven")).order();
      expect(await screen.next("event")).toMatchObject({ type: "ORDER_PLACED", payload: { orderId } });
    } finally {
      for (const socket of sockets.splice(0)) socket.close();
      await other.close();
    }
  });

  describe("tickets", () => {
    it("refuses a connection without a valid ticket", async () => {
      await expect(listen("not-a-ticket")).rejects.toThrow("ticket");
      // A login is not a ticket
      await expect(listen(staff.replace("access_token=", ""))).rejects.toThrow("ticket");
    });

    it("is never a login: a ticket can't be used as the access cookie", async () => {
      const staffOne = await staffTicket();
      const guestOne = await (await phoneAt("table-seven")).ticket();
      for (const ticket of [staffOne, guestOne]) {
        await http().get("/api/orders").set("Cookie", `access_token=${ticket}`).expect(401);
      }
    });

    it("opens one connection only", async () => {
      const ticket = await staffTicket();
      await listen(ticket);
      await expect(listen(ticket)).rejects.toThrow("ticket");
    });

    it("gives a phone a ticket only with a session", async () => {
      const { body } = await http().post(`${tableBase("table-seven")}/ticket`).expect(409);
      expect(body).toMatchObject({ reason: "SESSION_REQUIRED" });
      await http().post("/api/realtime/ticket").expect(401);
    });

    it("ends the connection when the right behind it ends", async () => {
      const soon = Math.floor(Date.now() / 1000) + 1;
      const ticket = await app.get(TicketService).issue({ type: "guest", restaurantId, tableId: await tableId("table-seven") }, soon);
      const { socket } = await listen(ticket);
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("still connected")), 3_000);
        socket.once("disconnect", () => (clearTimeout(timer), resolve()));
      });
    });
  });

  describe("missed events", () => {
    const missed = async (after: string | number) =>
      (await http().get(`/api/events?after=${after}`).set("Cookie", staff).expect(200)).body as MissedEvents;

    it("lists what came after a number, in order", async () => {
      const phone = await phoneAt("table-seven");
      const first = await phone.order();
      await http().post(`/api/orders/${first}/accept`).set("Cookie", staff).expect(204);

      expect(await missed(0)).toMatchObject({
        reset: false,
        seq: 3,
        events: [{ seq: 1, type: "ORDER_PLACED" }, { seq: 2, type: "CHECK_OPENED" }, { seq: 3, type: "ORDER_ACCEPTED" }],
      });
      expect(await missed(2)).toMatchObject({ reset: false, seq: 3, events: [{ seq: 3 }] });
      expect(await missed(3)).toEqual({ reset: false, seq: 3, events: [] });
    });

    it("says reset when the screen knows numbers the log doesn't, or the log has holes", async () => {
      await (await phoneAt("table-seven")).order();
      expect(await missed(9)).toEqual({ reset: true, seq: 1 });
      await db.event.deleteMany({ where: { restaurantId } });
      expect(await missed(0)).toEqual({ reset: true, seq: 1 });
    });

    it("refuses a number that isn't one", async () => {
      for (const after of ["-1", "x", "1.5"]) {
        await http().get(`/api/events?after=${after}`).set("Cookie", staff).expect(400);
      }
    });
  });
});
