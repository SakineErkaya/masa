import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request, { type Response } from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PasswordService } from "../src/modules/identity/password.service";
import { PrismaService } from "../src/shared/prisma/prisma.service";
import { assertTestDatabase } from "./test-database";

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = configureApp(moduleRef.createNestApplication());
  await app.init();
  return app;
}

// Empties every app table (new tables included automatically), never the migrations table
export async function resetDatabase(app: INestApplication): Promise<void> {
  assertTestDatabase(process.env["DATABASE_URL"] ?? "");
  const prisma = app.get(PrismaService);
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(", ");
  // Names come from pg_tables, not from user input
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
}

export async function seedOwner(app: INestApplication, email = "owner@example.com", password = "secret123") {
  const prisma = app.get(PrismaService);
  const passwordHash = await app.get(PasswordService).hash(password);
  const restaurant = await prisma.restaurant.create({ data: { name: "Lezzet Durağı", slug: `lezzet-${Date.now()}` } });
  const user = await prisma.user.create({ data: { name: "Ali", email, passwordHash } });
  await prisma.membership.create({ data: { userId: user.id, restaurantId: restaurant.id, role: "OWNER" } });
  return { user, restaurant, email, password };
}

// Finds a cookie in Set-Cookie headers; returns its value and the raw header for flag checks
export function getCookie(res: Response, name: string): { value: string; raw: string } | undefined {
  const header = res.headers["set-cookie"] as unknown as string[] | undefined;
  const raw = header?.find((c) => c.startsWith(`${name}=`));
  if (!raw) return undefined;
  return { value: decodeURIComponent(raw.slice(name.length + 1).split(";")[0] ?? ""), raw };
}

// Adds another user to an existing restaurant with the given role
export async function seedMember(
  app: INestApplication,
  restaurantId: string,
  role: "MANAGER" | "WAITER" | "KITCHEN" | "CASHIER",
  email: string,
  password = "secret123",
) {
  const prisma = app.get(PrismaService);
  const passwordHash = await app.get(PasswordService).hash(password);
  const user = await prisma.user.create({ data: { name: role, email, passwordHash } });
  await prisma.membership.create({ data: { userId: user.id, restaurantId, role } });
  return { user, email, password };
}

// Logs in and returns a Cookie header value carrying the access token
export async function loginCookie(app: INestApplication, email: string, password = "secret123") {
  const res = await request(app.getHttpServer()).post("/api/auth/login").send({ email, password }).expect(200);
  return `access_token=${getCookie(res, "access_token")?.value}`;
}
