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
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters (openssl rand -base64 48)"),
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
