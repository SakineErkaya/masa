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

// Sales lines of the checks a WHERE clause picks: approved orders, cancelled lines left out, VAT
// included. Each step joins on an index ("Order" by check, "OrderItem" by order), so even when the
// statistics are stale (right after a bulk load) and the planner picks nested loops, every loop is
// an index lookup. The CTEs that aggregate are MATERIALIZED: computed once, never once per outer row.
const lines = Prisma.sql`
  FROM "Check" c
  JOIN "Order" o ON o."checkId" = c."id" AND o."restaurantId" = c."restaurantId"
  JOIN "OrderItem" i ON i."orderId" = o."id" AND i."restaurantId" = o."restaurantId"`;
const lineTotal = Prisma.sql`i."unitPriceKurus"::bigint * i."quantity"`;
const countedLine = Prisma.sql`o."status" = 'ACCEPTED' AND i."status" <> 'VOID'`;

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
        ), counts AS MATERIALIZED (
          SELECT ${localDay(Prisma.sql`c."closedAt"`, zone)} AS day, COUNT(*) AS checks
          FROM "Check" c
          WHERE c."restaurantId" = ${restaurantId}::uuid AND c."status" = 'CLOSED' AND c."closedAt" >= ${dayStart(zone, days)}
          GROUP BY 1
        ), revenue AS MATERIALIZED (
          SELECT ${localDay(Prisma.sql`c."closedAt"`, zone)} AS day, SUM(${lineTotal}) AS total
          ${lines}
          WHERE c."restaurantId" = ${restaurantId}::uuid AND c."status" = 'CLOSED' AND c."closedAt" >= ${dayStart(zone, days)}
            AND ${countedLine}
          GROUP BY 1
        )
        SELECT to_char(d.day, 'YYYY-MM-DD') AS date, COALESCE(r.total, 0)::bigint AS revenue, COALESCE(k.checks, 0)::bigint AS checks
        FROM days d
        LEFT JOIN counts k ON k.day = d.day
        LEFT JOIN revenue r ON r.day = d.day
        ORDER BY d.day`,
    );
    return rows.map((row) => ({ date: row.date, revenueKurus: n(row.revenue), checkCount: n(row.checks) }));
  }

  // Closed so far today, and what the open tables hold
  async today(restaurantId: string, zone: string): Promise<SalesReport["today"]> {
    const [row] = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ date: string; revenue: bigint; checks: bigint; open: bigint; openTotal: bigint }[]>`
        WITH counts AS MATERIALIZED (
          SELECT COUNT(*) FILTER (WHERE c."status" = 'CLOSED') AS checks, COUNT(*) FILTER (WHERE c."status" = 'OPEN') AS open
          FROM "Check" c
          WHERE c."restaurantId" = ${restaurantId}::uuid AND (c."status" = 'OPEN' OR c."closedAt" >= ${dayStart(zone, 0)})
        ), sums AS MATERIALIZED (
          SELECT SUM(${lineTotal}) FILTER (WHERE c."status" = 'CLOSED') AS revenue,
            SUM(${lineTotal}) FILTER (WHERE c."status" = 'OPEN') AS "openTotal"
          ${lines}
          WHERE c."restaurantId" = ${restaurantId}::uuid AND (c."status" = 'OPEN' OR c."closedAt" >= ${dayStart(zone, 0)})
            AND ${countedLine}
        )
        SELECT
          to_char((now() AT TIME ZONE ${zone})::date, 'YYYY-MM-DD') AS date,
          COALESCE(sums.revenue, 0)::bigint AS revenue,
          counts.checks,
          counts.open,
          COALESCE(sums."openTotal", 0)::bigint AS "openTotal"
        FROM counts CROSS JOIN sums`,
    );
    return {
      date: row?.date ?? "",
      revenueKurus: n(row?.revenue ?? 0),
      checkCount: n(row?.checks ?? 0),
      openCheckCount: n(row?.open ?? 0),
      openTotalKurus: n(row?.openTotal ?? 0),
    };
  }

  // Portions of closed checks in the same `days` full days as dailySales (today is the Bugün card's);
  // the newest name of a dish
  async topItems(restaurantId: string, zone: string, days: number, limit: number): Promise<SalesReport["topItems"]> {
    const rows = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ menuItemId: string; name: string; quantity: bigint; revenue: bigint }[]>`
        SELECT i."menuItemId",
          (array_agg(i."name" ORDER BY o."createdAt" DESC))[1] AS name,
          SUM(i."quantity")::bigint AS quantity,
          SUM(i."unitPriceKurus"::bigint * i."quantity")::bigint AS revenue
        FROM "OrderItem" i
        JOIN "Order" o ON o."id" = i."orderId" AND o."restaurantId" = i."restaurantId"
        JOIN "Check" c ON c."id" = o."checkId" AND c."restaurantId" = o."restaurantId"
        WHERE i."restaurantId" = ${restaurantId}::uuid AND o."status" = 'ACCEPTED' AND i."status" <> 'VOID'
          AND c."status" = 'CLOSED' AND c."closedAt" >= ${dayStart(zone, days)} AND c."closedAt" < ${dayStart(zone, 0)}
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
        FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId" AND o."restaurantId" = i."restaurantId"
        WHERE i."restaurantId" = ${restaurantId}::uuid AND i."readyAt" IS NOT NULL AND o."decidedAt" IS NOT NULL
          AND i."readyAt" >= ${dayStart(zone, days - 1)}`,
    );
    const median = row?.median ?? null;
    return { medianMinutes: median === null ? null : Math.round(median * 10) / 10, itemCount: n(row?.items ?? 0) };
  }
}
