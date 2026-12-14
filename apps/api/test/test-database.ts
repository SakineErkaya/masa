// E2E tests use a separate database so they can wipe data without touching dev data
const TEST_DB_NAME = "masa_test";

export function testDatabaseUrl(): string {
  const base = process.env["DATABASE_URL"];
  if (!base) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");
  const url = new URL(base);
  url.pathname = `/${TEST_DB_NAME}`;
  return url.toString();
}

// Safety lock: anything destructive must call this first
export function assertTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_test")) {
    throw new Error(`Refusing to run destructive test code against "${name}"`);
  }
}
