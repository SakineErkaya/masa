import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Local dev reads the monorepo root .env; in CI/Railway the vars come from the environment
const rootEnv = "../../.env";
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Not run by migrations in Prisma 7; run explicitly with pnpm db:seed
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
