import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestApp, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";

type Group = { id: string; name: string; modifiers: { id: string; name: string }[] };

describe("/api/menu modifier groups", () => {
  let app: INestApplication;
  let cookie: string;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  let itemId: string;
  const http = () => request(app.getHttpServer());

  const createGroup = async (body: object, as = cookie) =>
    (await http().post("/api/menu/modifier-groups").set("Cookie", as).send(body).expect(201)).body as Group;
  const addModifier = async (groupId: string, body: object) =>
    (await http().post(`/api/menu/modifier-groups/${groupId}/modifiers`).set("Cookie", cookie).send(body).expect(201))
      .body as { id: string };
  const setGroups = (groupIds: string[], as = cookie) =>
    http().put(`/api/menu/items/${itemId}/modifier-groups`).set("Cookie", as).send({ groupIds });
  const menuItem = async () => {
    const res = await http().get("/api/menu").set("Cookie", cookie).expect(200);
    return res.body.categories[0].items[0] as { modifierGroups: Group[] };
  };

  beforeAll(async () => {
    app = await createTestApp();
  });

  // Each test starts with one restaurant that has one item to attach groups to
  beforeEach(async () => {
    await resetDatabase();
    owner = await seedOwner(app);
    cookie = await loginCookie(app, owner.email);
    const category = await http().post("/api/menu/categories").set("Cookie", cookie).send({ name: "Ana yemekler" });
    const item = await http()
      .post("/api/menu/items")
      .set("Cookie", cookie)
      .send({ categoryId: category.body.id, name: "Burger", priceKurus: 34_900, vatRate: 10, station: "HOT" });
    itemId = item.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("puts an item's groups and their choices into the menu, in order", async () => {
    const doneness = await createGroup({ name: "Pişme derecesi", minSelect: 1, maxSelect: 1 });
    await addModifier(doneness.id, { name: "Orta" });
    await addModifier(doneness.id, { name: "İyi pişmiş" });
    const extras = await createGroup({ name: "Ekstralar", maxSelect: 3 });
    await addModifier(extras.id, { name: "Cheddar", priceDeltaKurus: 2_500 });

    await setGroups([extras.id, doneness.id]).expect(200);

    const item = await menuItem();
    expect(item.modifierGroups.map((g) => g.name)).toEqual(["Ekstralar", "Pişme derecesi"]);
    expect(item.modifierGroups[1]).toMatchObject({
      minSelect: 1,
      maxSelect: 1,
      modifiers: [
        { name: "Orta", priceDeltaKurus: 0, isAvailable: true },
        { name: "İyi pişmiş", priceDeltaKurus: 0, isAvailable: true },
      ],
    });
    expect(item.modifierGroups[0]?.modifiers[0]).toMatchObject({ name: "Cheddar", priceDeltaKurus: 2_500 });
  });

  it("refuses a range that can't be satisfied, also when a PATCH sends one end", async () => {
    const create = await http()
      .post("/api/menu/modifier-groups")
      .set("Cookie", cookie)
      .send({ name: "Ekstralar", minSelect: 3, maxSelect: 2 })
      .expect(400);
    expect(Object.keys(create.body.errors)).toEqual(["maxSelect"]);

    // Stored range is 0..1; raising only the minimum to 2 would break it
    const group = await createGroup({ name: "Sos" });
    const patch = await http()
      .patch(`/api/menu/modifier-groups/${group.id}`)
      .set("Cookie", cookie)
      .send({ minSelect: 2 })
      .expect(400);
    expect(Object.keys(patch.body.errors)).toEqual(["maxSelect"]);

    await http()
      .post(`/api/menu/modifier-groups/${group.id}/modifiers`)
      .set("Cookie", cookie)
      .send({ name: "İndirimli", priceDeltaKurus: -500 })
      .expect(400);
  });

  it("replaces an item's groups as a whole and rejects ids it can't use", async () => {
    const a = await createGroup({ name: "A" });
    const b = await createGroup({ name: "B" });
    await setGroups([a.id, b.id, a.id]).expect(200);
    expect((await menuItem()).modifierGroups.map((g) => g.name)).toEqual(["A", "B"]);

    await setGroups([b.id]).expect(200);
    expect((await menuItem()).modifierGroups.map((g) => g.name)).toEqual(["B"]);

    // Another restaurant's group looks like a group that doesn't exist
    const other = await seedOwner(app, "other@example.com");
    const otherGroup = await createGroup({ name: "Başkasının" }, await loginCookie(app, other.email));
    const res = await setGroups([b.id, otherGroup.id]).expect(400);
    expect(Object.keys(res.body.errors)).toEqual(["groupIds"]);
    // Nothing changed by the rejected request
    expect((await menuItem()).modifierGroups.map((g) => g.name)).toEqual(["B"]);
  });

  it("removes archived groups from items and archived choices from groups", async () => {
    const group = await createGroup({ name: "Ekstralar", maxSelect: 2 });
    const cheddar = await addModifier(group.id, { name: "Cheddar", priceDeltaKurus: 2_500 });
    await addModifier(group.id, { name: "Jalapeño", priceDeltaKurus: 1_500 });
    await setGroups([group.id]).expect(200);

    await http().delete(`/api/menu/modifiers/${cheddar.id}`).set("Cookie", cookie).expect(204);
    expect((await menuItem()).modifierGroups[0]?.modifiers.map((m) => m.name)).toEqual(["Jalapeño"]);

    await http().delete(`/api/menu/modifier-groups/${group.id}`).set("Cookie", cookie).expect(204);
    expect((await menuItem()).modifierGroups).toEqual([]);
    const list = await http().get("/api/menu/modifier-groups").set("Cookie", cookie).expect(200);
    expect(list.body).toEqual([]);
    // Already archived: gone as far as the API is concerned
    await http().delete(`/api/menu/modifier-groups/${group.id}`).set("Cookie", cookie).expect(404);
    await http().patch(`/api/menu/modifiers/${cheddar.id}`).set("Cookie", cookie).send({ name: "x" }).expect(404);
  });

  it("lets every member read groups but only owners and managers change them", async () => {
    const group = await createGroup({ name: "Sos" });
    const waiter = await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com");
    const waiterCookie = await loginCookie(app, waiter.email);

    await http().get("/api/menu/modifier-groups").set("Cookie", waiterCookie).expect(200);
    await http().post("/api/menu/modifier-groups").set("Cookie", waiterCookie).send({ name: "x" }).expect(403);
    await setGroups([group.id], waiterCookie).expect(403);
  });

  it("keeps another restaurant's groups out of reach", async () => {
    const group = await createGroup({ name: "Sos" });
    const other = await seedOwner(app, "other@example.com");
    const otherCookie = await loginCookie(app, other.email);

    await http().patch(`/api/menu/modifier-groups/${group.id}`).set("Cookie", otherCookie).send({ name: "x" }).expect(404);
    await http()
      .post(`/api/menu/modifier-groups/${group.id}/modifiers`)
      .set("Cookie", otherCookie)
      .send({ name: "x" })
      .expect(404);
    const list = await http().get("/api/menu/modifier-groups").set("Cookie", otherCookie).expect(200);
    expect(list.body).toEqual([]);
  });
});
