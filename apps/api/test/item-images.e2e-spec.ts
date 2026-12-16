import type { INestApplication } from "@nestjs/common";
import { ITEM_IMAGE_MAX_BYTES, menuItemSchema, menuSchema } from "@repo/shared/menu";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ImageStorage } from "../src/shared/storage/image-storage";
import { createTestApp, loginCookie, resetDatabase, seedMember, seedOwner } from "./helpers";
import type { MemoryImageStorage } from "./memory-image-storage";

describe("/api/menu/items/:id/image", () => {
  let app: INestApplication;
  let storage: MemoryImageStorage;
  let photo: Buffer;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  let cookie: string;
  let itemId: string;
  const http = () => request(app.getHttpServer());
  const upload = (data = photo, as = cookie, id = itemId) =>
    http().put(`/api/menu/items/${id}/image`).set("Cookie", as).attach("image", data, "photo.jpg");

  beforeAll(async () => {
    app = await createTestApp();
    storage = app.get<MemoryImageStorage>(ImageStorage);
    photo = await sharp({ create: { width: 300, height: 200, channels: 3, background: "red" } })
      .jpeg()
      .toBuffer();
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    await resetDatabase();
    storage.files.clear();
    owner = await seedOwner(app);
    cookie = await loginCookie(app, owner.email);
    const category = await http()
      .post("/api/menu/categories")
      .set("Cookie", cookie)
      .send({ name: "Pizza" })
      .expect(201);
    const item = await http()
      .post("/api/menu/items")
      .set("Cookie", cookie)
      .send({ categoryId: category.body.id, name: "Margarita", priceKurus: 30_000, vatRate: 10, station: "HOT" })
      .expect(201);
    itemId = item.body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("stores both sizes and returns their addresses, also in the menu", async () => {
    const item = menuItemSchema.parse((await upload().expect(200)).body);
    const urls = [item.image?.url, item.image?.thumbnailUrl];
    expect([...storage.files.keys()].map((key) => storage.publicUrl(key)).sort()).toEqual([...urls].sort());

    const menu = menuSchema.parse((await http().get("/api/menu").set("Cookie", cookie).expect(200)).body);
    expect(menu.categories[0]?.items[0]?.image).toEqual(item.image);
  });

  it("replaces the image under a new address and removes the old files", async () => {
    const first = (await upload().expect(200)).body;
    const second = (await upload().expect(200)).body;
    expect(second.image.url).not.toBe(first.image.url);
    expect(storage.files.size).toBe(2);
  });

  it("leaves one image when two uploads arrive at once", async () => {
    const results = await Promise.all([upload(), upload()]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    expect(storage.files.size).toBe(2);
  });

  it("deletes the image, and accepts deleting it twice", async () => {
    await upload().expect(200);
    const remove = () => http().delete(`/api/menu/items/${itemId}/image`).set("Cookie", cookie).expect(204);
    await remove();
    await remove();
    expect(storage.files.size).toBe(0);
    const menu = await http().get("/api/menu").set("Cookie", cookie).expect(200);
    expect(menu.body.categories[0].items[0].image).toBeNull();
  });

  it("keeps the current image when storing the new one fails halfway", async () => {
    const before = (await upload().expect(200)).body;
    const save = storage.save.bind(storage);
    vi.spyOn(storage, "save").mockImplementation((key, data) =>
      key.endsWith("-full.webp") ? Promise.reject(new Error("storage down")) : save(key, data),
    );
    await upload().expect(500);

    const menu = await http().get("/api/menu").set("Cookie", cookie).expect(200);
    expect(menu.body.categories[0].items[0].image).toEqual(before.image);
    expect(storage.files.size).toBe(2);
  });

  it("rejects a missing, fake or oversized file", async () => {
    const missing = await http().put(`/api/menu/items/${itemId}/image`).set("Cookie", cookie).expect(400);
    expect(missing.body.errors).toEqual({ image: ["Fotoğraf seçin"] });
    const fake = await upload(Buffer.from("not an image")).expect(400);
    expect(fake.body.errors.image).toHaveLength(1);
    await upload(Buffer.alloc(ITEM_IMAGE_MAX_BYTES + 1)).expect(413);
    expect(storage.files.size).toBe(0);
  });

  it("is for owners and managers only", async () => {
    const waiter = await seedMember(app, owner.restaurant.id, "WAITER", "waiter@example.com");
    const manager = await seedMember(app, owner.restaurant.id, "MANAGER", "manager@example.com");
    const waiterCookie = await loginCookie(app, waiter.email);
    await upload(photo, waiterCookie).expect(403);
    await http().delete(`/api/menu/items/${itemId}/image`).set("Cookie", waiterCookie).expect(403);
    await upload(photo, await loginCookie(app, manager.email)).expect(200);
  });

  it("keeps another restaurant's items out of reach", async () => {
    await upload().expect(200);
    const other = await seedOwner(app, "other@example.com");
    const otherCookie = await loginCookie(app, other.email);
    await upload(photo, otherCookie).expect(404);
    await http().delete(`/api/menu/items/${itemId}/image`).set("Cookie", otherCookie).expect(404);
    expect(storage.files.size).toBe(2);
  });
});
