import { Injectable } from "@nestjs/common";
import type { SalesReport } from "@repo/shared/reporting";
import { PrismaService } from "../../../shared/prisma/prisma.service";

// Read-only payment figures for the reporting module: billing's tables stay billing's
@Injectable()
export class PaymentsQuery {
  constructor(private readonly prisma: PrismaService) {}

  // Taken in the `days` full local days before today, the window of the sales chart; a voided
  // payment never happened.
  // amountKurus is what went to the bill: a cash guest's change is not in it.
  async byMethod(restaurantId: string, zone: string, days: number): Promise<SalesReport["paymentMethods"]> {
    const rows = await this.prisma.tenantTransaction(
      restaurantId,
      (tx) => tx.$queryRaw<{ method: "CASH" | "CARD"; amount: bigint; count: bigint }[]>`
        SELECT p."method", SUM(p."amountKurus")::bigint AS amount, COUNT(*) AS count
        FROM "Payment" p
        WHERE p."restaurantId" = ${restaurantId}::uuid AND p."voidedAt" IS NULL
          AND p."createdAt" >= ((((now() AT TIME ZONE ${zone})::date - ${days}::int)::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC')
          AND p."createdAt" < (((now() AT TIME ZONE ${zone})::date::timestamp AT TIME ZONE ${zone}) AT TIME ZONE 'UTC')
        GROUP BY p."method"
        ORDER BY amount DESC`,
    );
    return rows.map((row) => ({ method: row.method, amountKurus: Number(row.amount), count: Number(row.count) }));
  }
}
