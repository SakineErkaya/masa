import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // tsconfig keeps JSX for Next to compile; Vitest has to transform it itself (slices export .tsx too)
  oxc: { jsx: { runtime: "automatic" } },
  // Unit tests only (pure functions); browser flows will be covered by Playwright
  test: { include: ["src/**/*.spec.ts"] },
});
