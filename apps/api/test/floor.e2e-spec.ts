import type { INestApplication } from "@nestjs/common";
import type { Floor, FloorTable } from "@repo/shared/floor";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

describe("/api/floor", () => {
  let app: INestApplication;
  let cookie: string;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  const http = () => request(app.getHttpServer());

  // Small helpers that go through the real HTTP API
  const createArea = async (name: string) =>
    (await http().post("/api/floor/areas").set("Cookie", cookie).send({ name }).expect(201)).body as { id: string };
  const createTable = async (name: string, body: object = {}) =>
    (await http().post("/api/floor/tables").set("Cookie", cookie).send({ name, ...body }).expect(201))
      .body as FloorTable;
  const saveLayout = (areaId: string, tables: object[]) =>
    http().put(`/api/floor/areas/${areaId}/layout`).set("Cookie", cookie).send({ tables });
  const place = (id: string, x: number, y: number, w = 2, h = 2) => ({ id, x, y, w, h, shape: "RECT" });
  const floor = async () => (await http().get("/api/floor").set("Cookie", cookie).expect(200)).body as Floor;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    owner = await seedOwner(app);
    cookie = await loginCookie(app, owner.email);
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates areas and tables; a new table starts off the plan with a code of its own", async () => {
    const salon = await createArea("Salon");
    const table = await createTable("Masa 1", { areaId: salon.id, seats: 6 });
    expect(table).toEqual({
      id: expect.any(String),
      name: "Masa 1",
      seats: 6,
      areaId: salon.id,
      shape: "RECT",
      x: null,
      y: null,
      w: 2,
      h: 2,
    });
    expect(await floor()).toEqual({ areas: [{ id: salon.id, name: "Salon" }], tables: [table] });

    // The code is not in the plan; editors get it separately, for printing
    const { slug, codes } = (await http().get("/api/floor/codes").set("Cookie", cookie).expect(200)).body as {
      slug: string;
      codes: { id: string; code: string }[];
    };
    expect(slug).toBe(owner.restaurant.slug);
    expect(codes).toEqual([{ id: table.id, code: expect.stringMatching(/^[A-Za-z0-9_-]{12}$/) }]);
  });

  it("keeps active names unique", async () => {
    await createArea("Salon");
    await http().post("/api/floor/areas").set("Cookie", cookie).send({ name: "Salon" }).expect(409);
    await createTable("Masa 1");
    const res = await http().post("/api/floor/tables").set("Cookie", cookie).send({ name: "Masa 1" }).expect(409);
    expect(res.body.message).toBe("Bu adla bir masa zaten var.");
  });

  it("saves an area's plan and takes tables left out back off it", async () => {
    const salon = await createArea("Salon");
    const [one, two] = [await createTable("Masa 1"), await createTable("Masa 2")];
    await saveLayout(salon.id, [place(one.id, 0, 0), { ...place(two.id, 2, 0, 4, 2), shape: "ROUND" }]).expect(200);
    expect((await floor()).tables).toMatchObject([
      { name: "Masa 1", areaId: salon.id, x: 0, y: 0 },
      { name: "Masa 2", areaId: salon.id, x: 2, y: 0, w: 4, shape: "ROUND" },
    ]);

    const res = await saveLayout(salon.id, [place(two.id, 10, 10)]).expect(200);
    expect((res.body as Floor).tables).toMatchObject([
      { name: "Masa 1", areaId: salon.id, x: null, y: null },
      { name: "Masa 2", x: 10, y: 10 },
    ]);
  });

  it("swaps two tables in one save", async () => {
    const salon = await createArea("Salon");
    const [one, two] = [await createTable("Masa 1"), await createTable("Masa 2")];
    await saveLayout(salon.id, [place(one.id, 0, 0), place(two.id, 2, 0)]).expect(200);
    // Halfway through, both would stand on the same cells: the overlap rule runs at commit
    await saveLayout(salon.id, [place(one.id, 2, 0), place(two.id, 0, 0)]).expect(200);
    expect((await floor()).tables.map(({ x }) => x)).toEqual([2, 0]);
  });

  it("moves a table to another area", async () => {
    const [salon, garden] = [await createArea("Salon"), await createArea("Bahçe")];
    const table = await createTable("Masa 1");
    await saveLayout(salon.id, [place(table.id, 0, 0)]).expect(200);
    await saveLayout(garden.id, [place(table.id, 5, 5)]).expect(200);
    expect((await floor()).tables).toMatchObject([{ areaId: garden.id, x: 5, y: 5 }]);
  });

  it.each([
    ["overlap", [place("a", 0, 0), place("b", 1, 1)], "İki masa üst üste geliyor."],
    ["leave the grid", [place("a", 23, 0)], "Masa planın dışına taşıyor."],
    ["appear twice", [place("a", 0, 0), place("a", 4, 4)], "Aynı masa planda iki kez var."],
  ])("refuses tables that %s", async (_, tables, message) => {
    const salon = await createArea("Salon");
    const ids: Record<string, string> = { a: (await createTable("A")).id, b: (await createTable("B")).id };
    const res = await saveLayout(
      salon.id,
      tables.map((t) => ({ ...t, id: ids[t.id] })),
    ).expect(400);
    expect(res.body.message).toBe(message);
  });

  it("refuses sizes outside the limits before they reach the database", async () => {
    const salon = await createArea("Salon");
    const table = await createTable("Masa 1");
    await saveLayout(salon.id, [place(table.id, 0, 0, 7, 2)]).expect(400);
    await saveLayout(salon.id, [place(table.id, -1, 0)]).expect(400);
  });

  it("lets the database refuse overlaps the API missed", async () => {
    const salon = await createArea("Salon");
    const [one, two] = [await createTable("Masa 1"), await createTable("Masa 2")];
    const db = app.get(SystemPrismaService);
    await db.table.update({ where: { id: one.id }, data: { areaId: salon.id, x: 0, y: 0 } });
    await expect(
      db.table.update({ where: { id: two.id }, data: { areaId: salon.id, x: 1, y: 1 } }),
    ).rejects.toThrow(/Table_no_overlap/);
  });

  it("doesn't place another restaurant's table", async () => {
    const salon = await createArea("Salon");
    const other = await seedOwner(app, "other@example.com");
    const theirs = await app
      .get(SystemPrismaService)
      .table.create({ data: { restaurantId: other.restaurant.id, name: "Masa 9", code: "their-code" } });
    await saveLayout(salon.id, [place(theirs.id, 0, 0)]).expect(404);
  });

  it("archives a table, unless its check is still open", async () => {
    const table = await createTable("Masa 1");
    const db = app.get(SystemPrismaService);
    const check = await db.check.create({ data: { restaurantId: owner.restaurant.id, tableId: table.id, joinCode: "0427" } });

    const res = await http().delete(`/api/floor/tables/${table.id}`).set("Cookie", cookie).expect(409);
    expect(res.body.message).toBe("Masada açık adisyon var; önce kasada kapatın.");

    await db.check.update({ where: { id: check.id }, data: { status: "CLOSED", closedAt: new Date() } });
    await http().delete(`/api/floor/tables/${table.id}`).set("Cookie", cookie).expect(204);
    expect((await floor()).tables).toEqual([]);
    // The name can be used again
    await createTable("Masa 1");
  });

  it("archives an area only when it is empty", async () => {
    const salon = await createArea("Salon");
    const table = await createTable("Masa 1", { areaId: salon.id });
    await http().delete(`/api/floor/areas/${salon.id}`).set("Cookie", cookie).expect(409);
    await http().delete(`/api/floor/tables/${table.id}`).set("Cookie", cookie).expect(204);
    await http().delete(`/api/floor/areas/${salon.id}`).set("Cookie", cookie).expect(204);
    await http().post("/api/floor/tables").set("Cookie", cookie).send({ name: "Masa 2", areaId: salon.id }).expect(404);
  });

  it("replaces a table's code, so the old QR stops working", async () => {
    const table = await createTable("Masa 1");
    const before = (await http().get("/api/floor/codes").set("Cookie", cookie)).body.codes[0].code as string;
    const res = await http().post(`/api/floor/tables/${table.id}/code`).set("Cookie", cookie).expect(201);
    expect(res.body.code).not.toBe(before);
    await http().get(`/api/public/restaurants/${owner.restaurant.slug}/tables/${before}`).expect(404);
    await http().get(`/api/public/restaurants/${owner.restaurant.slug}/tables/${res.body.code}`).expect(200);
  });

  it("shows the plan to every member but lets only owners and managers change it", async () => {
    const salon = await createArea("Salon");
    const table = await createTable("Masa 1");
    const { email } = await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com");
    const waiter = await loginCookie(app, email);

    await http().get("/api/floor").set("Cookie", waiter).expect(200);
    await http().get("/api/floor/codes").set("Cookie", waiter).expect(403);
    await http().post("/api/floor/tables").set("Cookie", waiter).send({ name: "Masa 2" }).expect(403);
    await http().put(`/api/floor/areas/${salon.id}/layout`).set("Cookie", waiter).send({ tables: [] }).expect(403);
    await http().post(`/api/floor/tables/${table.id}/code`).set("Cookie", waiter).expect(403);

    const { email: managerEmail } = await seedMember(app, owner.restaurant.id, "MANAGER", "manager@example.com");
    const manager = await loginCookie(app, managerEmail);
    await http().patch(`/api/floor/tables/${table.id}`).set("Cookie", manager).send({ seats: 8 }).expect(200);
  });
});
