import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";

// Answers why a table can't be archived right now ("Masada açık adisyon var"), or null.
// Runs inside the archiving transaction.
export type TableInUseCheck = (
  tx: Prisma.TransactionClient,
  restaurantId: string,
  tableId: string,
) => Promise<string | null>;

// Floor must not read other modules' tables (checks belong to ordering), and it can't import
// ordering either: ordering already depends on floor. So the dependency is turned around:
// modules that use tables register a check here when they start, and floor only asks.
@Injectable()
export class TableUsage {
  private readonly checks: TableInUseCheck[] = [];

  register(check: TableInUseCheck): void {
    this.checks.push(check);
  }

  async reasonNotToArchive(tx: Prisma.TransactionClient, restaurantId: string, tableId: string) {
    for (const check of this.checks) {
      const reason = await check(tx, restaurantId, tableId);
      if (reason) return reason;
    }
    return null;
  }
}
