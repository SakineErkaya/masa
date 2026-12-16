import type { INestApplication } from "@nestjs/common";
import { publicMenuSchema } from "@repo/shared/menu";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, loginCookie, resetDatabase, seedOwner } from "./helpers";

describe("GET /api/public/restaurants/:slug/menu", () => {
  let app: INestApplication;
  let cookie: string;
  let slug: string;
  let categoryId: string;
  const http = () => request(app.getHttpServer());

  const post = async (path: string, body: object, as = cookie) =>
    (await http().post(`/api/menu/${path}`).set("Cookie", as).send(body).expect(201)).body as { id: string };
  const addItem = (name: string, body: object = {}) =>
    post("items", { categoryId, name, priceKurus: 34_900, vatRate: 10, station: "HOT", ...body });
  // No cookie: a guest
  const guestMenu = async (of = slug) =>
    (await http().get(`/api/public/restaurants/${of}/menu`).expect(200)).body;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await resetDatabase();
    const owner = await seedOwner(app);
    slug = owner.restaurant.slug;
    cookie = await loginCookie(app, owner.email);
    categoryId = (await post("categories", { name: "Ana yemekler" })).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("gives a guest exactly the public fields, choices included", async () => {
    const item = await addItem("Burger", { description: "Cheddar", allergens: ["GLUTEN"], isAvailable: false });
    const group = await post("modifier-groups", { name: "Pişme derecesi", minSelect: 1 });
    const modifier = await post(`modifier-groups/${group.id}/modifiers`, { name: "Orta" });
    await http()
      .put(`/api/menu/items/${item.id}/modifier-groups`)
      .set("Cookie", cookie)
      .send({ groupIds: [group.id] })
      .expect(200);

    const body = await guestMenu();

    // toEqual on the raw body: an extra field (VAT rate, station, restaurant id) fails the test
    expect(body).toEqual({
      restaurant: { name: "Lezzet Durağı", currency: "TRY" },
      categories: [
        {
          id: categoryId,
          name: "Ana yemekler",
          items: [
            {
              id: item.id,
              name: "Burger",
              description: "Cheddar",
              priceKurus: 34_900,
              allergens: ["GLUTEN"],
              // Sold out items stay visible, marked as such
              isAvailable: false,
              image: null,
              modifierGroups: [
                {
                  id: group.id,
                  name: "Pişme derecesi",
                  minSelect: 1,
                  maxSelect: 1,
                  modifiers: [{ id: modifier.id, name: "Orta", priceDeltaKurus: 0, isAvailable: true }],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(publicMenuSchema.safeParse(body).success).toBe(true);
  });

  it("leaves out archived items and categories with nothing to show", async () => {
    await addItem("Burger");
    const removed = await addItem("Eski ürün");
    await http().delete(`/api/menu/items/${removed.id}`).set("Cookie", cookie).expect(204);
    await post("categories", { name: "Boş kategori" });

    const body = await guestMenu();
    expect(body.categories.map((c: { name: string }) => c.name)).toEqual(["Ana yemekler"]);
    expect(body.categories[0].items.map((i: { name: string }) => i.name)).toEqual(["Burger"]);
  });

  it("shows only the restaurant in the address, even to another restaurant's owner", async () => {
    await addItem("Burger");
    const other = await seedOwner(app, "other@example.com");
    const otherCookie = await loginCookie(app, other.email);
    const otherCategory = await post("categories", { name: "Pizzalar" }, otherCookie);
    await post(
      "items",
      { categoryId: otherCategory.id, name: "Margarita", priceKurus: 30_000, vatRate: 10, station: "HOT" },
      otherCookie,
    );

    const names = (body: { categories: { name: string }[] }) => body.categories.map((c) => c.name);
    expect(names(await guestMenu())).toEqual(["Ana yemekler"]);
    expect(names(await guestMenu(other.restaurant.slug))).toEqual(["Pizzalar"]);
    const signedIn = await http().get(`/api/public/restaurants/${slug}/menu`).set("Cookie", otherCookie).expect(200);
    expect(names(signedIn.body)).toEqual(["Ana yemekler"]);
  });

  // %00 would be a database error (500) if it reached PostgreSQL
  it.each(["yok-boyle-bir-yer", "Buyuk-Harf", "a%00b", "a".repeat(500)])("answers 404 for the slug %s", async (bad) => {
    await http().get(`/api/public/restaurants/${bad}/menu`).expect(404);
  });

  it("keeps the panel's menu behind sign-in", async () => {
    await http().get("/api/menu").expect(401);
  });
});
