import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Env vars are always strings; coerce "4000" -> 4000
  PORT: z.coerce.number().int().positive().default(4000),
  // The API never connects as the owner (DATABASE_URL, migrations only): see shared/prisma
  APP_DATABASE_URL: z.url(),
  SYSTEM_DATABASE_URL: z.url(),
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters (openssl rand -base64 48)"),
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
