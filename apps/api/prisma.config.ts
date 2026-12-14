import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Local dev reads the monorepo root .env; in CI/Railway the vars come from the environment
const rootEnv = "../../.env";
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
