// Shared by every app that uses @repo/ui (apps/web re-exports it)
/** @type {import('postcss-load-config').Config} */
const config = {
  plugins: { "@tailwindcss/postcss": {} },
};

export default config;
