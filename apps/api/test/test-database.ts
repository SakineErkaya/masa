export const TEST_PROXY_SECRET = "test-proxy-secret-".padEnd(40, "x");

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
    REDIS_URL: testRedisUrl(),
    // Tests send it as the web proxy would (rate-limit.e2e-spec)
    PROXY_SECRET: TEST_PROXY_SECRET,
  };
}

// Redis database 1, so test keys never mix with development data in database 0. (Pub/sub channels
// are shared by all databases; rooms are named after restaurant ids, so messages reach no one.)
export function testRedisUrl(): string {
  const url = new URL(process.env["REDIS_URL"] ?? "redis://localhost:6379");
  url.pathname = "/1";
  return url.toString();
}

// Safety lock: anything destructive must call this first
export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_test")) {
    throw new Error(`Refusing to run destructive test code against "${name}"`);
  }
}
