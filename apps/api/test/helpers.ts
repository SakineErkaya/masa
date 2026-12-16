import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { Client } from "pg";
import request, { type Response } from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { PasswordService } from "../src/modules/identity/password.service";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { ImageStorage } from "../src/shared/storage/image-storage";
import { MemoryImageStorage } from "./memory-image-storage";
import { assertTestDatabase } from "./test-database";

export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ImageStorage)
    .useValue(new MemoryImageStorage())
    .compile();
  const app = configureApp(moduleRef.createNestApplication<NestExpressApplication>());
  await app.init();
  return app;
}

// Empties every app table (new tables included automatically), never the migrations table.
// Uses the owner connection: the API's roles may not TRUNCATE, and RLS would hide rows anyway.
export async function resetDatabase(): Promise<void> {
  const url = process.env["DATABASE_URL"] ?? "";
  assertTestDatabase(url);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const { rows } = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (rows.length === 0) return;
    // Names come from pg_tables, not from user input
    const list = rows.map((t) => `"public"."${t.tablename}"`).join(", ");
    await client.query(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
  } finally {
    await client.end();
  }
}

export async function seedOwner(app: INestApplication, email = "owner@example.com", password = "secret123") {
  const prisma = app.get(SystemPrismaService);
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
  const prisma = app.get(SystemPrismaService);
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
