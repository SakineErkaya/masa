import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Unit tests only (pure functions); browser flows will be covered by Playwright
  test: { include: ["src/**/*.spec.ts"] },
});
