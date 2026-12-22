import { ConflictException, Injectable } from "@nestjs/common";
import type { Prisma } from "../../../generated/prisma/client";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { TablesService } from "../../floor/tables.service";
import { CheckRepository } from "../infrastructure/check-repository";
import { modifiersSchema } from "../infrastructure/order-view";

export type LedgerCheck = { id: string; tableId: string; tableName: string; version: number; openedAt: Date };

// One line of the bill as the cash desk sees it: no station, no kitchen times
export type LedgerLine = {
  id: string;
  name: string;
  choices: string[];
  unitPriceKurus: number;
  quantity: number;
  vatRate: number;
  voided: boolean;
};

const checkFields = { id: true, tableId: true, version: true, openedAt: true } as const;

/**
 * What ordering lets the cash desk (billing) do with a check. Billing never reads the ordering
 * tables itself: it goes through here, inside its own transaction, so a payment and the check
 * it was taken against are written together or not at all.
 */
@Injectable()
export class CheckLedger {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tables: TablesService,
    private readonly checks: CheckRepository,
  ) {}

  // Open checks, oldest first, for the cash desk's list
  async listOpen(restaurantId: string): Promise<LedgerCheck[]> {
    const rows = await this.prisma.forTenant(restaurantId).check.findMany({
      where: { restaurantId, status: "OPEN" },
      orderBy: { openedAt: "asc" },
      select: checkFields,
    });
    const names = await this.tables.namesById(restaurantId, rows.map((row) => row.tableId));
    return rows.map((row) => ({ ...row, tableName: names.get(row.tableId) ?? "" }));
  }

  // Without a lock: for showing the bill. Paying uses lockOpen instead.
  async findOpen(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<LedgerCheck | null> {
    const row = await tx.check.findFirst({ where: { id: checkId, restaurantId, status: "OPEN" }, select: checkFields });
    if (!row) return null;
    const names = await this.tables.namesById(restaurantId, [row.tableId]);
    return { ...row, tableName: names.get(row.tableId) ?? "" };
  }

  // FOR UPDATE until the caller's transaction ends: no order, cancel or payment gets in between
  lockOpen(tx: Prisma.TransactionClient, restaurantId: string, checkId: string) {
    return this.checks.lockOpenById(tx, restaurantId, checkId);
  }

  bumpVersion(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<void> {
    return this.checks.bumpVersion(tx, restaurantId, [checkId]);
  }

  // Lines of the check (only accepted orders are on one), in the order they were sent
  async lines(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<LedgerLine[]> {
    const rows = await tx.orderItem.findMany({
      where: { restaurantId, order: { checkId } },
      orderBy: [{ order: { createdAt: "asc" } }, { position: "asc" }],
      select: { id: true, name: true, modifiers: true, unitPriceKurus: true, quantity: true, vatRate: true, status: true },
    });
    return rows.map(({ modifiers, status, ...row }) => ({
      ...row,
      choices: modifiersSchema.parse(modifiers).map(({ name }) => name),
      voided: status === "VOID",
    }));
  }

  // The kitchen's rule for ending a sitting: nothing still on its way
  async assertAllServed(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<void> {
    const unserved = await tx.orderItem.count({
      where: { restaurantId, order: { checkId }, status: { in: ["NEW", "FIRED", "READY"] } },
    });
    if (unserved > 0) {
      throw new ConflictException(`Masada servis edilmemiş ${unserved} ürün var. Önce servis edin veya iptal ettirin.`);
    }
  }

  // The caller holds the lock from lockOpen; the kitchen's rule is checked again on the way
  async close(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<void> {
    await this.assertAllServed(tx, restaurantId, checkId);
    const { tableId } = await tx.check.update({
      where: { id: checkId },
      data: { status: "CLOSED", closedAt: new Date() },
      select: { tableId: true },
    });
    // The guests have left: nobody at this table is waiting for staff any more. No event of its
    // own: CHECK_CLOSED already makes every screen read the table again.
    await tx.waiterCall.updateMany({ where: { restaurantId, tableId, resolvedAt: null }, data: { resolvedAt: new Date() } });
  }
}
