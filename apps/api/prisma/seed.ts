import { ConfigService } from "@nestjs/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { validateEnv } from "../src/shared/config/env";
import { createImageStorage } from "../src/shared/storage/storage.module";
import { DEMO_PASSWORD, DEMO_STAFF, DEMO_TABLES, seedDemo } from "./demo-data";

// Run with: pnpm db:seed (prisma db seed -> tsx prisma/seed.ts)
async function main() {
  // Known-password demo accounts must never reach production
  if (process.env["NODE_ENV"] === "production") {
    throw new Error("Refusing to seed demo accounts with NODE_ENV=production");
  }
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) throw new Error("DATABASE_URL is not set (copy .env.example to .env)");

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    // The same storage the API uses, or it would not find the photos
    const storage = createImageStorage(new ConfigService(validateEnv(process.env)));
    const { restaurant, historyDays } = await seedDemo(prisma, storage);
    console.log(`Seeded "${restaurant.name}" (slug: ${restaurant.slug}). Demo logins, password "${DEMO_PASSWORD}":`);
    for (const staff of DEMO_STAFF) console.log(`  ${staff.role.padEnd(8)} ${staff.email}`);
    console.log(`Guest menu at a table: /m/${restaurant.slug}/${DEMO_TABLES[6]?.code}`);
    console.log(historyDays > 0 ? `Added ${historyDays} days of closed tables for the dashboard.` : "Sales history already there.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
