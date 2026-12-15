// E2E tests use a separate database so they can wipe data without touching dev data
const TEST_DB_NAME = "masa_test";

// Same server and role, test database
function toTestDatabase(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (copy .env.example to .env)`);
  const url = new URL(value);
  url.pathname = `/${TEST_DB_NAME}`;
  return url.toString();
}

// Owner connection: creating the database, migrations, wiping tables
export function testDatabaseUrl(): string {
  return toTestDatabase("DATABASE_URL");
}

// All three connections pointed at the test database (owner + the API's two roles)
export function testDatabaseEnv() {
  return {
    DATABASE_URL: testDatabaseUrl(),
    APP_DATABASE_URL: toTestDatabase("APP_DATABASE_URL"),
    SYSTEM_DATABASE_URL: toTestDatabase("SYSTEM_DATABASE_URL"),
  };
}

// Safety lock: anything destructive must call this first
export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_test")) {
    throw new Error(`Refusing to run destructive test code against "${name}"`);
  }
}
