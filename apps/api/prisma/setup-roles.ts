import { existsSync } from "node:fs";
import { Client } from "pg";

// The roles the API connects as. They are created (without login) by the
// add_row_level_security migration; this script lets them log in with the
// passwords from the connection URLs in .env. Safe to run again: it just resets them.
const ROLES = [
  { name: "masa_app", urlVar: "APP_DATABASE_URL" },
  { name: "masa_system", urlVar: "SYSTEM_DATABASE_URL" },
] as const;

type RoleUrls = Record<(typeof ROLES)[number]["urlVar"], string>;

export async function setupRoles(ownerUrl: string, urls: RoleUrls): Promise<void> {
  const client = new Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    for (const role of ROLES) {
      const url = new URL(urls[role.urlVar]);
      const user = decodeURIComponent(url.username);
      // Role names are fixed by the migration (policies and grants refer to them)
      if (user !== role.name) throw new Error(`${role.urlVar} must connect as "${role.name}", not "${user}"`);
      const password = decodeURIComponent(url.password);
      if (!password) throw new Error(`${role.urlVar} has no password`);
      // ALTER ROLE takes no bind parameters, so the password is escaped as a SQL literal
      await client.query(`ALTER ROLE ${role.name} WITH LOGIN PASSWORD ${client.escapeLiteral(password)}`);
    }
  } finally {
    await client.end();
  }
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

// CLI: pnpm db:roles (after migrations)
if (require.main === module) {
  // Same rule as prisma.config.ts: the root .env fills in, real env vars win
  if (existsSync("../../.env")) process.loadEnvFile("../../.env");
  setupRoles(requireEnv("DATABASE_URL"), {
    APP_DATABASE_URL: requireEnv("APP_DATABASE_URL"),
    SYSTEM_DATABASE_URL: requireEnv("SYSTEM_DATABASE_URL"),
  })
    .then(() => console.log("Database roles ready: masa_app, masa_system"))
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
