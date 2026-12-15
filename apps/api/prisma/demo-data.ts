import { hash } from "argon2";
import type { PrismaClient } from "../src/generated/prisma/client";
import type { Role } from "../src/generated/prisma/enums";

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

  return { restaurant, staffCount: DEMO_STAFF.length };
}
