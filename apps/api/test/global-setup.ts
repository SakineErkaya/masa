import { execFileSync } from "node:child_process";
import { Client } from "pg";
import { setupRoles } from "../prisma/setup-roles";
import { assertTestDatabase, testDatabaseEnv } from "./test-database";

// Runs once before the e2e project: create the test database and apply migrations
export default async function setup() {
  const env = testDatabaseEnv();
  const testUrl = env.DATABASE_URL;
  assertTestDatabase(testUrl);
  const dbName = new URL(testUrl).pathname.slice(1);

  // Connect to the always-present maintenance DB, since the test DB may not exist yet
  const adminUrl = new URL(testUrl);
  adminUrl.pathname = "/postgres";
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
    // Postgres has no CREATE DATABASE IF NOT EXISTS; the name is a constant, not user input
    if (rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await admin.end();
  }

  // deploy (not dev): applies existing migrations only, never prompts or generates
  execFileSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "inherit",
  });

  // The API connects as masa_app / masa_system (created by the migration), like in production
  await setupRoles(testUrl, env);
}
