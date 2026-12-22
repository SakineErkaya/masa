import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hash } from "argon2";
import type { PrismaClient } from "../src/generated/prisma/client";
import type { Allergen, Role, Station } from "../src/generated/prisma/enums";
import { newImageKey, processItemImage, saveImageFiles } from "../src/modules/menu/item-image";
import type { ImageStorage } from "../src/shared/storage/image-storage";
import { seedDemoHistory } from "./demo-history";

// Public demo credentials for local development; never seeded in production
export const DEMO_PASSWORD = "demo1234";
export const DEMO_RESTAURANT = { name: "Lezzet Durağı", slug: "demo" };
export const DEMO_STAFF: { email: string; name: string; role: Role }[] = [
  { email: "owner@demo.masa.app", name: "Ayşe Yılmaz", role: "OWNER" },
  { email: "manager@demo.masa.app", name: "Mehmet Kaya", role: "MANAGER" },
  { email: "waiter@demo.masa.app", name: "Zeynep Demir", role: "WAITER" },
  { email: "kitchen@demo.masa.app", name: "Can Öztürk", role: "KITCHEN" },
  { email: "cashier@demo.masa.app", name: "Elif Şahin", role: "CASHIER" },
];

type DemoItem = {
  name: string;
  description?: string;
  priceKurus: number;
  vatRate: number;
  station: Station;
  allergens?: Allergen[];
};

// A small but realistic menu; prices are VAT-included kuruş (34900 = 349,00 TL)
export const DEMO_MENU: { name: string; items: DemoItem[] }[] = [
  {
    name: "Başlangıçlar",
    items: [
      { name: "Mercimek çorbası", description: "Limon ve kıtır ekmekle", priceKurus: 14_000, vatRate: 10, station: "HOT", allergens: ["GLUTEN", "CELERY"] },
      { name: "Humus", description: "Tahinli, zeytinyağlı", priceKurus: 16_500, vatRate: 10, station: "COLD", allergens: ["SESAME"] },
      { name: "Çıtır kalamar", description: "Tarator sos ile", priceKurus: 29_500, vatRate: 10, station: "HOT", allergens: ["MOLLUSCS", "GLUTEN", "NUTS"] },
    ],
  },
  {
    name: "Ana yemekler",
    items: [
      { name: "Izgara köfte", description: "Piyaz ve közlenmiş biber ile", priceKurus: 38_500, vatRate: 10, station: "HOT", allergens: ["GLUTEN", "EGGS"] },
      { name: "Tavuk şiş", description: "Bulgur pilavı ve salata ile", priceKurus: 33_000, vatRate: 10, station: "HOT" },
      { name: "Lezzet burger", description: "180 g dana, cheddar, karamelize soğan", priceKurus: 34_900, vatRate: 10, station: "HOT", allergens: ["GLUTEN", "MILK", "SESAME", "MUSTARD"] },
      { name: "Fırın sebze", description: "Mevsim sebzeleri, yoğurtlu sos", priceKurus: 26_500, vatRate: 10, station: "HOT", allergens: ["MILK"] },
    ],
  },
  {
    name: "Salatalar",
    items: [
      { name: "Çoban salata", priceKurus: 15_000, vatRate: 10, station: "COLD" },
      { name: "Sezar salata", description: "Izgara tavuk, parmesan, kruton", priceKurus: 27_500, vatRate: 10, station: "COLD", allergens: ["GLUTEN", "MILK", "EGGS", "FISH"] },
    ],
  },
  {
    name: "Tatlılar",
    items: [
      { name: "Fırın sütlaç", priceKurus: 14_500, vatRate: 10, station: "COLD", allergens: ["MILK"] },
      { name: "Fıstıklı baklava", description: "4 dilim", priceKurus: 22_000, vatRate: 10, station: "COLD", allergens: ["GLUTEN", "NUTS", "MILK"] },
    ],
  },
  {
    name: "İçecekler",
    items: [
      { name: "Ayran", priceKurus: 4_500, vatRate: 10, station: "BAR", allergens: ["MILK"] },
      { name: "Taze sıkma portakal suyu", priceKurus: 9_500, vatRate: 10, station: "BAR" },
      { name: "Türk kahvesi", priceKurus: 8_000, vatRate: 10, station: "BAR" },
      { name: "Bira (50 cl)", priceKurus: 22_000, vatRate: 20, station: "BAR", allergens: ["GLUTEN"] },
    ],
  },
];

// Menu only on the first run: categories have no natural unique key to upsert on, and
// re-running must not undo what was changed in the panel
async function seedDemoMenu(prisma: PrismaClient, restaurantId: string) {
  if ((await prisma.category.count({ where: { restaurantId } })) > 0) return;
  for (const [categoryPosition, category] of DEMO_MENU.entries()) {
    const { id: categoryId } = await prisma.category.create({
      data: { restaurantId, name: category.name, position: categoryPosition },
    });
    for (const [position, item] of category.items.entries()) {
      const { id: menuItemId } = await prisma.menuItem.create({ data: { ...item, restaurantId, categoryId, position } });
      await prisma.priceHistory.create({ data: { restaurantId, menuItemId, priceKurus: item.priceKurus } });
    }
  }
}

// Choice groups, attached to items by name. Prices are VAT included, in kuruş.
export const DEMO_MODIFIER_GROUPS: {
  name: string;
  minSelect: number;
  maxSelect: number;
  modifiers: { name: string; priceDeltaKurus?: number }[];
  items: string[];
}[] = [
  {
    name: "Pişme derecesi",
    minSelect: 1,
    maxSelect: 1,
    modifiers: [{ name: "Az pişmiş" }, { name: "Orta" }, { name: "İyi pişmiş" }],
    items: ["Lezzet burger", "Izgara köfte"],
  },
  {
    name: "Burger ekstraları",
    minSelect: 0,
    maxSelect: 3,
    modifiers: [
      { name: "Ekstra cheddar", priceDeltaKurus: 2_500 },
      { name: "Jalapeño", priceDeltaKurus: 1_500 },
      { name: "Ekstra köfte", priceDeltaKurus: 12_000 },
    ],
    items: ["Lezzet burger"],
  },
  {
    name: "Şeker",
    minSelect: 1,
    maxSelect: 1,
    modifiers: [{ name: "Sade" }, { name: "Az şekerli" }, { name: "Orta" }, { name: "Şekerli" }],
    items: ["Türk kahvesi"],
  },
];

// Separate guard from the menu's, so databases seeded before modifiers existed get them too
async function seedDemoModifiers(prisma: PrismaClient, restaurantId: string) {
  if ((await prisma.modifierGroup.count({ where: { restaurantId } })) > 0) return;
  for (const [position, group] of DEMO_MODIFIER_GROUPS.entries()) {
    const { id: groupId } = await prisma.modifierGroup.create({
      data: { restaurantId, name: group.name, minSelect: group.minSelect, maxSelect: group.maxSelect, position },
    });
    await prisma.modifier.createMany({
      data: group.modifiers.map((modifier, i) => ({ ...modifier, restaurantId, groupId, position: i })),
    });
    for (const name of group.items) {
      const item = await prisma.menuItem.findFirst({ where: { restaurantId, name, archivedAt: null } });
      // Renamed or removed locally: skip rather than fail the seed
      if (!item) continue;
      const position = await prisma.menuItemModifierGroup.count({ where: { menuItemId: item.id } });
      await prisma.menuItemModifierGroup.create({ data: { restaurantId, menuItemId: item.id, groupId, position } });
    }
  }
}

// Files in demo-photos/, by item name. The other items stay without a photo on purpose,
// so the demo shows that state too.
export const DEMO_PHOTOS: Record<string, string> = {
  "Mercimek çorbası": "corba.webp",
  "Humus": "humus.webp",
  "Izgara köfte": "kofte.webp",
  "Tavuk şiş": "tavuk.webp",
  "Lezzet burger": "burger.webp",
  "Fırın sebze": "sebze.webp",
  "Çoban salata": "coban.webp",
  "Sezar salata": "sezar.webp",
  "Fıstıklı baklava": "baklava.webp",
  "Taze sıkma portakal suyu": "portakal.webp",
  "Türk kahvesi": "kahve.webp",
};

// Same guard idea again: only while no item has a photo, so panel changes survive a re-run
async function seedDemoPhotos(prisma: PrismaClient, storage: ImageStorage, restaurantId: string) {
  if ((await prisma.menuItem.count({ where: { restaurantId, imageKey: { not: null } } })) > 0) return;
  for (const [name, file] of Object.entries(DEMO_PHOTOS)) {
    const item = await prisma.menuItem.findFirst({ where: { restaurantId, name, archivedAt: null } });
    if (!item) continue;
    // Same processing as a real upload
    const images = await processItemImage(await readFile(join(__dirname, "demo-photos", file)));
    const imageKey = newImageKey(restaurantId, item.id);
    await saveImageFiles(storage, imageKey, images);
    await prisma.menuItem.update({ where: { id: item.id }, data: { imageKey } });
  }
}

// Fixed codes, unlike a real table's random one, so the demo links stay the same after every reset
export const DEMO_TABLES = Array.from({ length: 10 }, (_, i) => ({
  name: `Masa ${i + 1}`,
  code: `demo-masa-${i + 1}`,
  position: i,
}));

async function seedDemoTables(prisma: PrismaClient, restaurantId: string) {
  if ((await prisma.table.count({ where: { restaurantId } })) > 0) return;
  await prisma.table.createMany({ data: DEMO_TABLES.map((table) => ({ ...table, restaurantId })) });
}

type DemoPlace = { x: number; y: number; w: number; h: number; shape: "RECT" | "ROUND"; seats: number };

// Two areas on the 24 × 16 grid: four-seat tables and one long table inside, round ones outside
export const DEMO_AREAS: { name: string; tables: Record<string, DemoPlace> }[] = [
  {
    name: "Salon",
    tables: {
      "demo-masa-1": { x: 2, y: 2, w: 2, h: 2, shape: "RECT", seats: 4 },
      "demo-masa-2": { x: 7, y: 2, w: 2, h: 2, shape: "RECT", seats: 4 },
      "demo-masa-3": { x: 12, y: 2, w: 2, h: 2, shape: "RECT", seats: 4 },
      "demo-masa-4": { x: 2, y: 7, w: 2, h: 2, shape: "ROUND", seats: 2 },
      "demo-masa-5": { x: 7, y: 7, w: 2, h: 2, shape: "ROUND", seats: 2 },
      "demo-masa-6": { x: 12, y: 7, w: 6, h: 2, shape: "RECT", seats: 10 },
    },
  },
  {
    name: "Bahçe",
    tables: {
      "demo-masa-7": { x: 3, y: 3, w: 2, h: 2, shape: "ROUND", seats: 4 },
      "demo-masa-8": { x: 9, y: 3, w: 2, h: 2, shape: "ROUND", seats: 4 },
      "demo-masa-9": { x: 3, y: 9, w: 2, h: 2, shape: "ROUND", seats: 4 },
      "demo-masa-10": { x: 9, y: 9, w: 3, h: 2, shape: "RECT", seats: 6 },
    },
  },
];

// Only once: after that the plan belongs to whoever edits it
async function seedDemoFloor(prisma: PrismaClient, restaurantId: string) {
  if ((await prisma.area.count({ where: { restaurantId } })) > 0) return;
  for (const [position, { name, tables }] of DEMO_AREAS.entries()) {
    const area = await prisma.area.create({ data: { restaurantId, name, position } });
    for (const [code, place] of Object.entries(tables)) {
      await prisma.table.updateMany({
        where: { restaurantId, code, archivedAt: null, x: null },
        data: { areaId: area.id, ...place },
      });
    }
  }
}

// Idempotent: upserts on unique keys, and `update: {}` keeps local edits on re-runs
export async function seedDemo(prisma: PrismaClient, storage: ImageStorage) {
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: DEMO_RESTAURANT.slug },
    update: {},
    create: DEMO_RESTAURANT,
  });

  const passwordHash = await hash(DEMO_PASSWORD);
  for (const staff of DEMO_STAFF) {
    const user = await prisma.user.upsert({
      where: { email: staff.email },
      update: {},
      create: { email: staff.email, name: staff.name, passwordHash },
    });
    await prisma.membership.upsert({
      where: { userId_restaurantId: { userId: user.id, restaurantId: restaurant.id } },
      update: {},
      create: { userId: user.id, restaurantId: restaurant.id, role: staff.role },
    });
  }

  await seedDemoMenu(prisma, restaurant.id);
  await seedDemoModifiers(prisma, restaurant.id);
  await seedDemoPhotos(prisma, storage, restaurant.id);
  await seedDemoTables(prisma, restaurant.id);
  await seedDemoFloor(prisma, restaurant.id);
  // After the menu, the tables and the cashier: the history is made of them
  const historyDays = await seedDemoHistory(prisma, restaurant.id);

  return { restaurant, staffCount: DEMO_STAFF.length, historyDays };
}
