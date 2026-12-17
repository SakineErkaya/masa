import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaService } from "../src/shared/prisma/prisma.service";
import { RedisService } from "../src/shared/redis/redis.service";
import { createTestApp } from "./helpers";

describe("GET /health", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("connects to the test database, never the dev one", async () => {
    const prisma = app.get(PrismaService);
    const [row] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
    expect(row?.db).toBe("masa_test");
  });

  it("reports the database and Redis as up", async () => {
    await request(app.getHttpServer()).get("/api/health").expect(200, { status: "ok", db: "up", redis: "up" });
  });

  it("uses Redis database 1, never the dev one", () => {
    expect(app.get(RedisService).options.db).toBe(1);
  });
});
