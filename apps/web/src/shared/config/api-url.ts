// Where the NestJS API runs. Used by next.config.ts (rewrites, baked in at build time)
// and by server-side fetches, which cannot use the browser-relative /api path.
export const API_URL = process.env.API_URL ?? "http://localhost:4000";
