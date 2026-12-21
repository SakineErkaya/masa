import { billSchema, type Bill } from "@repo/shared/billing";
import type { LedgerCheck, LedgerLine } from "../../ordering/application/check-ledger";
import { billState, lineTotal, vatBreakdown, type PaidPayment } from "../domain/bill";
import type { PaymentRow } from "../infrastructure/payment-repository";

// Undone payments are history: they are shown, but no longer count
export const standing = (payments: readonly PaymentRow[]): PaidPayment[] =>
  payments.filter((payment) => payment.voidedAt === null);

// Check + lines + payments -> what the cash desk shows, parsed against the shared contract
export function toBill(check: LedgerCheck, lines: readonly LedgerLine[], payments: readonly PaymentRow[]): Bill {
  const live = standing(payments);
  const state = billState(lines, live);
  return billSchema.parse({
    checkId: check.id,
    tableId: check.tableId,
    tableName: check.tableName,
    openedAt: check.openedAt.toISOString(),
    version: check.version,
    totalKurus: state.totalKurus,
    paidKurus: state.paidKurus,
    remainingKurus: state.remainingKurus,
    lines: lines.map((line) => {
      const lineState = state.lines.get(line.id);
      return {
        ...line,
        totalKurus: line.voided ? 0 : lineTotal(line),
        paidKurus: lineState?.paidKurus ?? 0,
        leftKurus: lineState?.leftKurus ?? 0,
        paid: live.flatMap((payment) =>
          payment.allocations
            .filter((a) => a.orderItemId === line.id)
            .map(({ amountKurus, parts, count }) => ({ amountKurus, parts, count })),
        ),
      };
    }),
    payments: payments.map((payment) => ({
      ...payment,
      createdAt: payment.createdAt.toISOString(),
      voidedAt: payment.voidedAt?.toISOString() ?? null,
    })),
    vat: vatBreakdown(lines),
  });
}
