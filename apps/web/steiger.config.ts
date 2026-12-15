import fsd from "@feature-sliced/steiger-plugin";
import { defineConfig } from "steiger";

// FSD architecture linter: layer import direction, public APIs, slice structure
export default defineConfig([
  ...fsd.configs.recommended,
  {
    // _app/_pages are the FSD app/pages layers, renamed so they don't clash with Next's app/ and
    // pages/ routers (official FSD + Next.js guide). Steiger 0.10 doesn't know these names yet.
    files: ["./src/_app/**", "./src/_pages/**"],
    rules: { "fsd/typo-in-layer-name": "off" },
  },
]);
