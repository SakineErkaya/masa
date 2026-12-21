import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

const burger = { name: "Burger", priceKurus: 34_900, vatRate: 10, station: "HOT", allergens: ["GLUTEN", "MILK", "GLUTEN"] };

describe("/api/menu", () => {
  let app: INestApplication;
  let cookie: string;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  const http = () => request(app.getHttpServer());

  // Small helpers that go through the real HTTP API
  const createCategory = async (name: string, as = cookie) =>
    (await http().post("/api/menu/categories").set("Cookie", as).send({ name }).expect(201)).body as { id: string };
  const createItem = async (categoryId: string, body: object = burger) =>
    (await http().post("/api/menu/items").set("Cookie", cookie).send({ ...body, categoryId }).expect(201)).body as {
      id: string;
    };
  const priceRows = (menuItemId: string) =>
    app.get(SystemPrismaService).priceHistory.findMany({ where: { menuItemId }, orderBy: { validFrom: "asc" } });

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

  it("builds and returns the menu in order, items nested under their category", async () => {
    const mains = await createCategory("Ana yemekler");
    const drinks = await createCategory("İçecekler");
    await createItem(mains.id);
    await createItem(mains.id, { ...burger, name: "Köfte", allergens: [] });
    await createItem(drinks.id, { name: "Ayran", priceKurus: 4_500, vatRate: 10, station: "BAR" });

    const res = await http().get("/api/menu").set("Cookie", cookie).expect(200);
    expect(res.body.categories.map((c: { name: string }) => c.name)).toEqual(["Ana yemekler", "İçecekler"]);
    expect(res.body.categories[0].items.map((i: { name: string }) => i.name)).toEqual(["Burger", "Köfte"]);
    // Duplicate allergens are stored once; defaults applied
    expect(res.body.categories[0].items[0]).toMatchObject({
      priceKurus: 34_900,
      allergens: ["GLUTEN", "MILK"],
      isAvailable: true,
      description: null,
    });
  });

  it("rejects prices that aren't whole kuruş and VAT rates Turkey doesn't use", async () => {
    const { id } = await createCategory("Ana yemekler");
    const res = await http()
      .post("/api/menu/items")
      .set("Cookie", cookie)
      .send({ ...burger, categoryId: id, priceKurus: 349.9, vatRate: 18 })
      .expect(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(["priceKurus", "vatRate"]);
  });

  it("lets every member read the menu but only owners and managers change it", async () => {
    await createCategory("Ana yemekler");
    const waiter = await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com");
    const manager = await seedMember(app, owner.restaurant.id, "MANAGER", "manager@example.com");
    const waiterCookie = await loginCookie(app, waiter.email);

    await http().get("/api/menu").set("Cookie", waiterCookie).expect(200);
    await http().post("/api/menu/categories").set("Cookie", waiterCookie).send({ name: "x" }).expect(403);
    await createCategory("Tatlılar", await loginCookie(app, manager.email));
  });

  it("keeps another restaurant's menu out of reach", async () => {
    const { id: categoryId } = await createCategory("Ana yemekler");
    const { id: itemId } = await createItem(categoryId);
    const other = await seedOwner(app, "other@example.com");
    const otherCookie = await loginCookie(app, other.email);

    expect((await http().get("/api/menu").set("Cookie", otherCookie).expect(200)).body).toEqual({ categories: [] });
    await http().patch(`/api/menu/items/${itemId}`).set("Cookie", otherCookie).send({ priceKurus: 1 }).expect(404);
    await http().delete(`/api/menu/categories/${categoryId}`).set("Cookie", otherCookie).expect(404);
    // Can't attach an item to someone else's category either
    const res = await http()
      .post("/api/menu/items")
      .set("Cookie", otherCookie)
      .send({ ...burger, categoryId })
      .expect(400);
    expect(res.body.errors).toEqual({ categoryId: ["Kategori bulunamadı"] });
  });

  it("keeps a gapless price history, with exactly one current price", async () => {
    const { id: categoryId } = await createCategory("Ana yemekler");
    const { id } = await createItem(categoryId);
    const patch = (body: object) => http().patch(`/api/menu/items/${id}`).set("Cookie", cookie).send(body).expect(200);

    await patch({ priceKurus: 37_900 });
    await patch({ priceKurus: 37_900, name: "Burger XL" }); // same price: no new range
    await patch({ priceKurus: 39_900 });

    const rows = await priceRows(id);
    expect(rows.map((r) => r.priceKurus)).toEqual([34_900, 37_900, 39_900]);
    expect(rows.filter((r) => r.validTo === null)).toHaveLength(1);
    // Each range ends exactly where the next one starts
    rows.slice(1).forEach((row, i) => expect(rows[i]?.validTo).toEqual(row.validFrom));
  });

  it("archives instead of deleting, and won't archive a category that still has items", async () => {
    const { id: categoryId } = await createCategory("Ana yemekler");
    const { id: itemId } = await createItem(categoryId);

    const blocked = await http().delete(`/api/menu/categories/${categoryId}`).set("Cookie", cookie).expect(409);
    expect(blocked.body.message).toMatch(/1 ürün/);

    await http().delete(`/api/menu/items/${itemId}`).set("Cookie", cookie).expect(204);
    await http().delete(`/api/menu/categories/${categoryId}`).set("Cookie", cookie).expect(204);
    expect((await http().get("/api/menu").set("Cookie", cookie)).body).toEqual({ categories: [] });

    // Still in the database for past orders; its price is no longer current
    const item = await app.get(SystemPrismaService).menuItem.findUniqueOrThrow({ where: { id: itemId } });
    expect(item.archivedAt).not.toBeNull();
    expect((await priceRows(itemId)).every((r) => r.validTo !== null)).toBe(true);
    await http().patch(`/api/menu/items/${itemId}`).set("Cookie", cookie).send({ name: "x" }).expect(404);
  });

  it("lets the kitchen mark an item sold out and back, but change nothing else", async () => {
    const { id } = await createItem((await createCategory("Ana yemekler")).id);
    const kitchen = await loginCookie(
      app,
      (await seedMember(app, owner.restaurant.id, "KITCHEN", "kitchen@example.com")).email,
    );
    const waiter = await loginCookie(
      app,
      (await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com")).email,
    );
    const setAvailable = (isAvailable: unknown, as = kitchen, itemId = id) =>
      http().put(`/api/menu/items/${itemId}/availability`).set("Cookie", as).send({ isAvailable });
    const isAvailable = async () =>
      (await app.get(SystemPrismaService).menuItem.findUniqueOrThrow({ where: { id } })).isAvailable;

    await setAvailable(false).expect(204);
    expect(await isAvailable()).toBe(false);
    await setAvailable(true).expect(204);
    expect(await isAvailable()).toBe(true);

    await setAvailable(false, waiter).expect(403);
    await setAvailable("no").expect(400);
    await http().patch(`/api/menu/items/${id}`).set("Cookie", kitchen).send({ priceKurus: 1 }).expect(403);

    const stranger = await loginCookie(app, (await seedOwner(app, "other@example.com")).email);
    await setAvailable(false, stranger).expect(404);
    await http().delete(`/api/menu/items/${id}`).set("Cookie", cookie).expect(204);
    await setAvailable(false).expect(404); // archived
  });

  it("answers 400, not 500, for a malformed id", async () => {
    await http().patch("/api/menu/items/not-a-uuid").set("Cookie", cookie).send({ name: "x" }).expect(400);
  });
});
