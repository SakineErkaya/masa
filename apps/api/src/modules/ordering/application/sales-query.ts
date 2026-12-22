import { Injectable } from "@nestjs/common";
import type { DailySales, SalesReport } from "@repo/shared/reporting";
import { Prisma } from "../../../generated/prisma/client";
import { PrismaService } from "../../../shared/prisma/prisma.service";

// Sums come back as bigint (no overflow inside the database); kuruş totals fit a JS number by far
const n = (value: bigint | number | null) => Number(value ?? 0);

// Columns are stored as UTC without a zone (Prisma's TIMESTAMP(3)): pin them to UTC first, then
// read the wall clock in the restaurant's zone
const localDay = (column: Prisma.Sql, zone: string) => Prisma.sql`((${column} AT TIME ZONE 'UTC') AT TIME ZONE ${zone})::date`;
// The UTC moment the local day `daysAgo` before today started, comparable with the columns
const dayStart = (zone: string, daysAgo: number) =>
  Prisma.sql`((((now() AT TIME ZONE ${zone})::date - ${daysAgo}::int)::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC')`;

// What a check is worth: approved orders, cancelled lines left out, VAT included
const checkTotal = Prisma.sql`
  COALESCE((
    SELECT SUM(i."unitPriceKurus"::bigint * i."quantity")
    FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
    WHERE o."checkId" = c."id" AND o."status" = 'ACCEPTED' AND i."status" <> 'VOID'
  ), 0)`;

// Read-only sales figures for the reporting module: ordering's tables stay ordering's
@Injectable()
export class SalesQuery {
  constructor(private readonly prisma: PrismaService) {}

  // Every day of the last `days` before today, oldest first, empty days as 0
  async dailySales(restaurantId: string, zone: string, days: number): Promise<DailySales[]> {
    const rows = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ date: string; revenue: bigint; checks: bigint }[]>`
        WITH days AS (
          SELECT ((now() AT TIME ZONE ${zone})::date - offs) AS day FROM generate_series(1, ${days}::int) AS offs
        ), closed AS (
          SELECT ${localDay(Prisma.sql`c."closedAt"`, zone)} AS day, ${checkTotal} AS revenue
          FROM "Check" c
          WHERE c."restaurantId" = ${restaurantId}::uuid AND c."status" = 'CLOSED' AND c."closedAt" >= ${dayStart(zone, days)}
        )
        SELECT to_char(d.day, 'YYYY-MM-DD') AS date, COALESCE(SUM(closed.revenue), 0)::bigint AS revenue, COUNT(closed.day) AS checks
        FROM days d LEFT JOIN closed ON closed.day = d.day
        GROUP BY d.day ORDER BY d.day`,
    );
    return rows.map((row) => ({ date: row.date, revenueKurus: n(row.revenue), checkCount: n(row.checks) }));
  }

  // Closed so far today, and what the open tables hold
  async today(restaurantId: string, zone: string): Promise<SalesReport["today"]> {
    const [row] = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ date: string; revenue: bigint; checks: bigint; open: bigint; openTotal: bigint }[]>`
        SELECT
          to_char((now() AT TIME ZONE ${zone})::date, 'YYYY-MM-DD') AS date,
          COALESCE(SUM(${checkTotal}) FILTER (WHERE c."status" = 'CLOSED'), 0)::bigint AS revenue,
          COUNT(*) FILTER (WHERE c."status" = 'CLOSED') AS checks,
          COUNT(*) FILTER (WHERE c."status" = 'OPEN') AS open,
          COALESCE(SUM(${checkTotal}) FILTER (WHERE c."status" = 'OPEN'), 0)::bigint AS "openTotal"
        FROM "Check" c
        WHERE c."restaurantId" = ${restaurantId}::uuid
          AND (c."status" = 'OPEN' OR c."closedAt" >= ${dayStart(zone, 0)})`,
    );
    return {
      date: row?.date ?? "",
      revenueKurus: n(row?.revenue ?? 0),
      checkCount: n(row?.checks ?? 0),
      openCheckCount: n(row?.open ?? 0),
      openTotalKurus: n(row?.openTotal ?? 0),
    };
  }

  // Portions of closed checks in the last `days` (today included); the newest name of a dish
  async topItems(restaurantId: string, zone: string, days: number, limit: number): Promise<SalesReport["topItems"]> {
    const rows = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ menuItemId: string; name: string; quantity: bigint; revenue: bigint }[]>`
        SELECT i."menuItemId",
          (array_agg(i."name" ORDER BY o."createdAt" DESC))[1] AS name,
          SUM(i."quantity")::bigint AS quantity,
          SUM(i."unitPriceKurus"::bigint * i."quantity")::bigint AS revenue
        FROM "OrderItem" i
        JOIN "Order" o ON o."id" = i."orderId"
        JOIN "Check" c ON c."id" = o."checkId"
        WHERE i."restaurantId" = ${restaurantId}::uuid AND o."status" = 'ACCEPTED' AND i."status" <> 'VOID'
          AND c."status" = 'CLOSED' AND c."closedAt" >= ${dayStart(zone, days - 1)}
        GROUP BY i."menuItemId"
        ORDER BY quantity DESC, revenue DESC
        LIMIT ${limit}::int`,
    );
    return rows.map((row) => ({ menuItemId: row.menuItemId, name: row.name, quantity: n(row.quantity), revenueKurus: n(row.revenue) }));
  }

  // From the order's approval to the dish being ready, for dishes ready in the last `days`
  async prepTime(restaurantId: string, zone: string, days: number): Promise<SalesReport["prepTime"]> {
    const [row] = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ median: number | null; items: bigint }[]>`
        SELECT
          percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM i."readyAt" - o."decidedAt") / 60) AS median,
          COUNT(*) AS items
        FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
        WHERE i."restaurantId" = ${restaurantId}::uuid AND i."readyAt" IS NOT NULL AND o."decidedAt" IS NOT NULL
          AND i."readyAt" >= ${dayStart(zone, days - 1)}`,
    );
    const median = row?.median ?? null;
    return { medianMinutes: median === null ? null : Math.round(median * 10) / 10, itemCount: n(row?.items ?? 0) };
  }
}
