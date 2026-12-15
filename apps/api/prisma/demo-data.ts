import { hash } from "argon2";
import type { PrismaClient } from "../src/generated/prisma/client";
import type { Allergen, Role, Station } from "../src/generated/prisma/enums";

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

// Idempotent: upserts on unique keys, and `update: {}` keeps local edits on re-runs
export async function seedDemo(prisma: PrismaClient) {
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

  return { restaurant, staffCount: DEMO_STAFF.length };
}
