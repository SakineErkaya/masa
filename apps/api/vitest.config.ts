import { existsSync } from "node:fs";
import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";
import { testDatabaseUrl } from "./test/test-database";

const rootEnv = "../../.env";
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

export default defineConfig({
  // SWC emits decorator metadata (from tsconfig), which Nest DI needs
  plugins: [swc.vite()],
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.spec.ts"],
        },
      },
      {
        test: {
          name: "e2e",
          include: ["test/**/*.e2e-spec.ts"],
          globalSetup: ["test/global-setup.ts"],
          // Without DATABASE_URL, global-setup fails with a clear message; unit tests still run
          env: process.env["DATABASE_URL"] ? { DATABASE_URL: testDatabaseUrl() } : {},
          // Files share one database, so run them one at a time
          fileParallelism: false,
        },
      },
    ],
  },
});
