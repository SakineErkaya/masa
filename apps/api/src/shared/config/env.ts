import { z } from "zod";

// Only needed when STORAGE_DRIVER is r2
const R2_KEYS = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_PUBLIC_URL"] as const;

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    // Env vars are always strings; coerce "4000" -> 4000
    PORT: z.coerce.number().int().positive().default(4000),
    // The API never connects as the owner (DATABASE_URL, migrations only): see shared/prisma
    APP_DATABASE_URL: z.url(),
    SYSTEM_DATABASE_URL: z.url(),
    // Live updates across API servers and one-use tickets (docker compose locally)
    REDIS_URL: z.url().default("redis://localhost:6379"),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters (openssl rand -base64 48)"),
    // Pages allowed to open a live connection (CORS), comma separated. The browser connects to the
    // API directly for that: the /api proxy of the web app doesn't carry WebSockets.
    WEB_ORIGINS: z
      .string()
      .default("http://localhost:3000")
      .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
      .pipe(z.array(z.url()).min(1)),
    // Address the browser connects to for live updates. Unset: the page's own host on port 4000,
    // which also works from a phone on the local network.
    REALTIME_URL: z.url().optional(),
    // Shared with the web app: its /api proxy sends the visitor's IP with this, and only then is
    // that IP believed (rate limits). Unset locally: requests are counted by their own address.
    PROXY_SECRET: z.string().min(32, "PROXY_SECRET must be at least 32 characters (openssl rand -base64 48)").optional(),
    // Password reset links point here
    WEB_URL: z.url().default("http://localhost:3000"),
    // E-mail: Mailpit (docker compose, development) or Resend
    MAIL_DRIVER: z.enum(["mailpit", "resend"]).default("mailpit"),
    MAIL_FROM: z.string().min(3).default("Masa <no-reply@masa.local>"),
    MAILPIT_URL: z.url().default("http://localhost:8025"),
    RESEND_API_KEY: z.string().min(1).optional(),
    // Where uploaded images go: the local disk (development) or Cloudflare R2
    STORAGE_DRIVER: z.enum(["disk", "r2"]).default("disk"),
    R2_ACCOUNT_ID: z.string().min(1).optional(),
    R2_ACCESS_KEY_ID: z.string().min(1).optional(),
    R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
    R2_BUCKET: z.string().min(1).optional(),
    // Public address of the bucket (custom domain or r2.dev)
    R2_PUBLIC_URL: z.url().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production" && !env.PROXY_SECRET) {
      // Without it every visitor would look like the web server: one rate limit for everybody
      ctx.addIssue({ code: "custom", path: ["PROXY_SECRET"], message: "Required in production" });
    }
    if (env.MAIL_DRIVER === "resend" && !env.RESEND_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "Required when MAIL_DRIVER is resend" });
    }
    if (env.NODE_ENV === "production" && env.MAIL_DRIVER !== "resend") {
      // Mailpit only catches mail: in production nobody would ever get a reset link
      ctx.addIssue({ code: "custom", path: ["MAIL_DRIVER"], message: "Must be resend in production" });
    }
    if (env.NODE_ENV === "production" && !env.WEB_URL.startsWith("https://")) {
      // The default (localhost) would mail links that open nowhere
      ctx.addIssue({ code: "custom", path: ["WEB_URL"], message: "Must be the https address of the web app in production" });
    }
    if (env.STORAGE_DRIVER === "r2") {
      for (const key of R2_KEYS) {
        if (!env[key]) ctx.addIssue({ code: "custom", path: [key], message: "Required when STORAGE_DRIVER is r2" });
      }
    } else if (env.NODE_ENV === "production") {
      // Railway's disk is wiped on every deploy, so images would silently disappear
      ctx.addIssue({ code: "custom", path: ["STORAGE_DRIVER"], message: "Must be r2 in production" });
    }
  });

export type Env = z.infer<typeof envSchema>;

// Fail fast at startup; the message names the variables but never prints their values
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
