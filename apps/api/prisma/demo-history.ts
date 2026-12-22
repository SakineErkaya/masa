import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../src/generated/prisma/client";
import type { PaymentMethod, Station } from "../src/generated/prisma/enums";

// Two months of closed tables for the demo restaurant, so the dashboard has something to show.
// Written to the same tables real service fills; the dashboard reads them with its real queries.

// As many days as the dashboard's charts show (SALES_DAYS in @repo/shared/reporting)
export const HISTORY_DAYS = 60;
// The demo restaurant is in Istanbul, which has stayed on UTC+3 all year since 2016
const ZONE = "Europe/Istanbul";
const OFFSET = "+03:00";
const MINUTE = 60_000;

type MenuItem = { id: string; name: string; priceKurus: number; vatRate: number; station: Station; category: string };
type Line = { item: MenuItem; quantity: number; round: 0 | 1 };
type Sitting = { table: number; openedAt: Date; lines: Line[]; method: PaymentMethod | "SPLIT" };

// Same day, same numbers: a small, seedable random source (mulberry32)
function randomFor(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const between = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  // Earlier entries more likely: the first dishes of a category are its favourites
  const pickWeighted = <T>(list: readonly T[]) => {
    const weights = list.map((_, index) => 1 / (index + 1));
    let roll = next() * weights.reduce((a, b) => a + b, 0);
    for (const [index, weight] of weights.entries()) if ((roll -= weight) <= 0) return list[index];
    return list.at(-1);
  };
  return { next, between, pickWeighted };
}

// Checks per day by weekday, Sunday first: quiet Mondays, busy Fridays and Saturdays
const CHECKS_BY_WEEKDAY = [34, 16, 19, 21, 24, 36, 42];
const PARTY_SIZES = [1, 2, 2, 2, 2, 3, 3, 4, 4, 4, 5, 6];
// Minutes from the order to ready, by station
const PREP: Record<Station, [number, number]> = { BAR: [2, 6], COLD: [4, 10], HOT: [10, 22] };

// The demo menu's categories by what a table orders from them
const ROLE: Record<string, "starter" | "main" | "salad" | "dessert" | "drink"> = {
  Başlangıçlar: "starter",
  "Ana yemekler": "main",
  Salatalar: "salad",
  Tatlılar: "dessert",
  İçecekler: "drink",
};

// One day's sittings. `index` is the day's place in the history: business grows a little over it.
export function planDay(date: string, index: number, menu: readonly MenuItem[], tableCount: number): Sitting[] {
  const day = new Date(`${date}T12:00:00${OFFSET}`);
  const random = randomFor(Math.floor(day.getTime() / 86_400_000));
  const of = (role: string) => menu.filter((item) => ROLE[item.category] === role);
  const [starters, mains, salads, desserts, drinks] = ["starter", "main", "salad", "dessert", "drink"].map(of);
  if (!mains?.length || tableCount === 0) return [];

  const base = CHECKS_BY_WEEKDAY[day.getUTCDay()] ?? 20;
  const count = Math.round(base * (0.85 + random.next() * 0.3) * (0.9 + (index / HISTORY_DAYS) * 0.2));
  // When each table is free again, so one table never has two sittings at once
  const freeAt = Array.from({ length: tableCount }, () => 0);
  const sittings: Sitting[] = [];
  for (let n = 0; n < count; n++) {
    // Four in ten at lunch (12:00-14:30), the rest at dinner (18:30-21:30)
    const lunch = random.next() < 0.4;
    const start = lunch ? random.between(12 * 60, 14 * 60 + 30) : random.between(18 * 60 + 30, 21 * 60 + 30);
    const openedAt = new Date(`${date}T${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}:00${OFFSET}`);
    const table = freeAt.findIndex((free) => free <= openedAt.getTime());
    if (table === -1) continue;

    const guests = PARTY_SIZES[random.between(0, PARTY_SIZES.length - 1)] ?? 2;
    const lines: Line[] = [];
    const add = (item: MenuItem | undefined, round: 0 | 1 = 0) => {
      if (!item) return;
      const line = lines.find((l) => l.item.id === item.id && l.round === round);
      if (line) line.quantity++;
      else lines.push({ item, quantity: 1, round });
    };
    for (let guest = 0; guest < guests; guest++) {
      add(random.next() < 0.88 ? random.pickWeighted(mains) : random.pickWeighted(salads ?? []));
      if (random.next() < 0.85) add(random.pickWeighted(drinks ?? []));
      // Dessert and coffee come later, in a second order
      if (random.next() < 0.3) add(random.pickWeighted(desserts ?? []), 1);
    }
    // Starters and a salad are shared: one for every two guests
    if (random.next() < 0.55) for (let s = 0; s < Math.ceil(guests / 2); s++) add(random.pickWeighted(starters ?? []));
    if (random.next() < 0.35) add(random.pickWeighted(salads ?? []));

    const roll = random.next();
    const method = lines.length > 1 && roll < 0.15 ? "SPLIT" : roll < 0.68 ? "CARD" : "CASH";
    sittings.push({ table, openedAt, lines, method });
    freeAt[table] = openedAt.getTime() + (lunch ? 70 : 120) * MINUTE;
  }
  return sittings.sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime());
}

// Marks the guest sessions this seed writes (never a real token's hash, which is hex only)
const HISTORY_TOKEN = "demo-history-";

// The last HISTORY_DAYS days before today, in the restaurant's calendar
function historyDates(now: Date): string[] {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(now);
  const start = new Date(`${today}T12:00:00${OFFSET}`).getTime();
  return Array.from({ length: HISTORY_DAYS }, (_, i) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(start - (HISTORY_DAYS - i) * 86_400_000)),
  );
}

// Fills only the days this seed hasn't filled yet (its guest sessions carry HISTORY_TOKEN), so
// re-running adds nothing twice, a new day (yesterday) gets filled the next time, and a table
// closed by hand while trying the app doesn't leave its day empty. Uses the menu as it is now.
export async function seedDemoHistory(prisma: PrismaClient, restaurantId: string, now = new Date()) {
  const restaurant = await prisma.restaurant.findUniqueOrThrow({ where: { id: restaurantId }, select: { timezone: true } });
  if (restaurant.timezone !== ZONE) return 0;

  const dates = historyDates(now);
  const closedDays = await prisma.$queryRaw<{ day: string }[]>`
    SELECT DISTINCT to_char(((c."closedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${ZONE})::date, 'YYYY-MM-DD') AS day
    FROM "Check" c JOIN "GuestSession" s ON s."checkId" = c."id" AND s."restaurantId" = c."restaurantId"
    WHERE c."restaurantId" = ${restaurantId}::uuid AND c."status" = 'CLOSED' AND s."tokenHash" LIKE ${`${HISTORY_TOKEN}%`}`;
  const done = new Set(closedDays.map(({ day }) => day));
  const missing = dates.map((date, index) => ({ date, index })).filter(({ date }) => !done.has(date));
  if (missing.length === 0) return 0;

  const categories = await prisma.category.findMany({
    where: { restaurantId, archivedAt: null },
    select: { name: true, items: { where: { archivedAt: null }, orderBy: { position: "asc" }, select: { id: true, name: true, priceKurus: true, vatRate: true, station: true } } },
  });
  const menu = categories.flatMap((category) => category.items.map((item) => ({ ...item, category: category.name })));
  const tables = await prisma.table.findMany({ where: { restaurantId, archivedAt: null }, orderBy: { position: "asc" }, select: { id: true } });
  const cashier = await prisma.membership.findFirst({ where: { restaurantId, role: "CASHIER" }, select: { userId: true } });

  const rows = {
    checks: [] as Prisma.CheckCreateManyInput[],
    sessions: [] as Prisma.GuestSessionCreateManyInput[],
    orders: [] as Prisma.OrderCreateManyInput[],
    items: [] as Prisma.OrderItemCreateManyInput[],
    payments: [] as Prisma.PaymentCreateManyInput[],
    allocations: [] as Prisma.PaymentAllocationCreateManyInput[],
  };
  for (const { date, index } of missing) {
    const random = randomFor(index * 7919 + 17);
    for (const sitting of planDay(date, index, menu, tables.length)) {
      const tableId = tables[sitting.table]?.id;
      if (!tableId) continue;
      const checkId = randomUUID();
      const sessionId = randomUUID();
      rows.sessions.push({ id: sessionId, restaurantId, tableId, checkId, tokenHash: `${HISTORY_TOKEN}${sessionId}`, createdAt: sitting.openedAt });

      // Two rounds: the meal at once, dessert about three quarters of an hour later
      let lastServed = sitting.openedAt.getTime();
      const itemRows: { id: string; amountKurus: number; quantity: number }[] = [];
      for (const round of [0, 1] as const) {
        const lines = sitting.lines.filter((line) => line.round === round);
        if (lines.length === 0) continue;
        const orderId = randomUUID();
        const decidedAt = new Date(sitting.openedAt.getTime() + (round === 0 ? random.between(3, 8) : random.between(40, 60)) * MINUTE);
        rows.orders.push({ id: orderId, restaurantId, tableId, checkId, guestSessionId: sessionId, idempotencyKey: randomUUID(), status: "ACCEPTED", createdAt: new Date(decidedAt.getTime() - MINUTE), decidedAt });
        for (const [position, line] of lines.entries()) {
          const [min, max] = PREP[line.item.station];
          const readyAt = new Date(decidedAt.getTime() + random.between(min, max) * MINUTE + random.between(0, 59) * 1000);
          const servedAt = new Date(readyAt.getTime() + random.between(1, 4) * MINUTE);
          lastServed = Math.max(lastServed, servedAt.getTime());
          const id = randomUUID();
          itemRows.push({ id, amountKurus: line.item.priceKurus * line.quantity, quantity: line.quantity });
          rows.items.push({
            id,
            restaurantId,
            orderId,
            menuItemId: line.item.id,
            name: line.item.name,
            unitPriceKurus: line.item.priceKurus,
            vatRate: line.item.vatRate,
            station: line.item.station,
            quantity: line.quantity,
            position,
            status: "SERVED",
            readyAt,
            servedAt,
          });
        }
      }
      const closedAt = new Date(lastServed + random.between(10, 25) * MINUTE);
      rows.checks.push({ id: checkId, restaurantId, tableId, status: "CLOSED", joinCode: String(random.between(0, 9999)).padStart(4, "0"), openedAt: sitting.openedAt, closedAt, version: 1 });

      // Every portion paid in full; a split table pays half the lines by card, the rest in cash
      const groups: { method: PaymentMethod; lines: typeof itemRows }[] =
        sitting.method === "SPLIT"
          ? [
              { method: "CARD", lines: itemRows.filter((_, i) => i % 2 === 0) },
              { method: "CASH", lines: itemRows.filter((_, i) => i % 2 === 1) },
            ]
          : [{ method: sitting.method, lines: itemRows }];
      for (const group of groups) {
        const amountKurus = group.lines.reduce((sum, line) => sum + line.amountKurus, 0);
        if (amountKurus === 0) continue;
        const paymentId = randomUUID();
        // Cash: rounded up to the next 50 TL note
        const tenderedKurus = group.method === "CASH" ? Math.ceil(amountKurus / 5_000) * 5_000 : null;
        rows.payments.push({ id: paymentId, restaurantId, checkId, method: group.method, amountKurus, tenderedKurus, idempotencyKey: randomUUID(), takenById: cashier?.userId ?? null, createdAt: new Date(closedAt.getTime() - 2 * MINUTE) });
        for (const line of group.lines) {
          rows.allocations.push({ restaurantId, paymentId, orderItemId: line.id, amountKurus: line.amountKurus, count: line.quantity });
        }
      }
    }
  }

  // Parents before children; one transaction, so a failed run leaves no half-written days
  await prisma.$transaction([
    prisma.check.createMany({ data: rows.checks }),
    prisma.guestSession.createMany({ data: rows.sessions }),
    prisma.order.createMany({ data: rows.orders }),
    prisma.orderItem.createMany({ data: rows.items }),
    prisma.payment.createMany({ data: rows.payments }),
    prisma.paymentAllocation.createMany({ data: rows.allocations }),
  ]);
  // Thousands of rows at once: refresh the planner's statistics now instead of waiting for autovacuum
  await prisma.$executeRaw`ANALYZE "Check", "GuestSession", "Order", "OrderItem", "Payment", "PaymentAllocation"`;
  return missing.length;
}
