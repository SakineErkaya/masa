import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client";
import { newJoinCode } from "../domain/join-code";

type LockedCheck = { id: string; joinCode: string; failedJoinAttempts: number };

// Every method takes the caller's transaction: the row locks below last until it commits
@Injectable()
export class CheckRepository {
  // FOR UPDATE: whoever else needs this check (a join, an order, closing it) waits for us, so
  // nothing read here can change before we write. Raw SQL, because Prisma has no row locks.
  async lockOpen(tx: Prisma.TransactionClient, restaurantId: string, tableId: string): Promise<LockedCheck | null> {
    const [check] = await tx.$queryRaw<LockedCheck[]>`
      SELECT "id", "joinCode", "failedJoinAttempts" FROM "Check"
      WHERE "restaurantId" = ${restaurantId}::uuid AND "tableId" = ${tableId}::uuid AND "status" = 'OPEN'
      FOR UPDATE`;
    return check ?? null;
  }

  // Two waiters at once: skipDuplicates (ON CONFLICT DO NOTHING) makes the second one wait on
  // the one-open-check index and insert nothing; both then lock the same row.
  // isNew: this call opened the table (the other one found it open), so only one tells about it.
  async openOrLock(tx: Prisma.TransactionClient, restaurantId: string, tableId: string, openedById: string) {
    const { count } = await tx.check.createMany({
      data: [{ restaurantId, tableId, openedById, joinCode: newJoinCode() }],
      skipDuplicates: true,
    });
    const check = await this.lockOpen(tx, restaurantId, tableId);
    if (!check) throw new Error("The check was closed while it was being opened");
    return { ...check, isNew: count === 1 };
  }
}
