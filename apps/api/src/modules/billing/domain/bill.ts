// The bill of one check: what it costs, what is paid, what a new payment may do.
// Pure rules, no database: every case is tested in bill.spec.ts.

export type BillLine = {
  id: string;
  unitPriceKurus: number;
  quantity: number;
  vatRate: number;
  // Voided items are not on the bill
  voided: boolean;
};

// Money of a payment that went to one line. `parts`/`count`: which share of one portion was
// paid (½ = 1 of 2), so the screen can show it again; whole portions are parts = 1.
export type Allocation = { orderItemId: string; amountKurus: number; parts: number; count: number };

export type PaidPayment = { amountKurus: number; allocations: readonly Allocation[] };

export type LineState = { totalKurus: number; paidKurus: number; leftKurus: number };

export type BillState = {
  totalKurus: number;
  paidKurus: number;
  remainingKurus: number;
  lines: Map<string, LineState>;
};

export const lineTotal = (line: Pick<BillLine, "unitPriceKurus" | "quantity">) => line.unitPriceKurus * line.quantity;

// Payments are those still standing: undone ones are left out by the caller
export function billState(lines: readonly BillLine[], payments: readonly PaidPayment[]): BillState {
  const state = new Map<string, LineState>();
  for (const line of lines) {
    if (line.voided) continue;
    const total = lineTotal(line);
    state.set(line.id, { totalKurus: total, paidKurus: 0, leftKurus: total });
  }
  for (const payment of payments) {
    for (const a of payment.allocations) {
      const line = state.get(a.orderItemId);
      // A line voided after it was paid: its money still counts as paid on the check
      if (!line) continue;
      line.paidKurus += a.amountKurus;
      line.leftKurus -= a.amountKurus;
    }
  }
  const totalKurus = [...state.values()].reduce((sum, l) => sum + l.totalKurus, 0);
  const paidKurus = payments.reduce((sum, p) => sum + p.amountKurus, 0);
  return { totalKurus, paidKurus, remainingKurus: totalKurus - paidKurus, lines: state };
}

export type PaymentProblem =
  | "NOTHING_TO_PAY" // zero or negative
  | "MORE_THAN_REMAINING" // the check would be overpaid
  | "UNKNOWN_LINE" // not on this bill (another check, or voided)
  | "MORE_THAN_LINE" // more than what is left of that line
  | "SHARE_INVALID" // parts/count don't describe a share of the line
  | "AMOUNT_NOT_ALLOCATIONS"; // paying by item: the amount must be exactly the items

// Paying by item (allocations) or as an amount (none). Both may be mixed on one check: an amount
// payment is tied to no line, so "÷ 3, then this burger is mine" stays consistent as long as no
// payment goes over what is left of the check or of a line.
export function checkPayment(
  bill: BillState,
  lines: readonly BillLine[],
  request: { amountKurus: number; allocations: readonly Allocation[] },
): PaymentProblem | null {
  if (!Number.isSafeInteger(request.amountKurus) || request.amountKurus <= 0) return "NOTHING_TO_PAY";
  if (request.amountKurus > bill.remainingKurus) return "MORE_THAN_REMAINING";
  if (request.allocations.length === 0) return null;

  // One line may appear more than once (a whole köfte and half of another): its parts add up
  const perLine = new Map<string, number>();
  for (const a of request.allocations) {
    const state = bill.lines.get(a.orderItemId);
    const line = lines.find((l) => l.id === a.orderItemId);
    if (!state || !line) return "UNKNOWN_LINE";
    if (!shareFits(line, a)) return "SHARE_INVALID";
    const onLine = (perLine.get(a.orderItemId) ?? 0) + a.amountKurus;
    if (onLine > state.leftKurus) return "MORE_THAN_LINE";
    perLine.set(a.orderItemId, onLine);
  }
  const sum = [...perLine.values()].reduce((total, amount) => total + amount, 0);
  return sum === request.amountKurus ? null : "AMOUNT_NOT_ALLOCATIONS";
}

// Whole portions cost exactly the unit price each. A share (1 of 3) costs one of the equal parts
// of a portion, which differ by at most a kuruş (295,00 in 3: 98,34 / 98,33 / 98,33).
function shareFits(line: BillLine, a: Allocation): boolean {
  const { parts, count, amountKurus } = a;
  if (!Number.isSafeInteger(parts) || !Number.isSafeInteger(count) || parts < 1 || count < 1) return false;
  if (parts === 1) return count <= line.quantity && amountKurus === line.unitPriceKurus * count;
  if (parts > 10 || count >= parts) return false;
  const low = Math.floor(line.unitPriceKurus / parts) * count;
  const high = Math.ceil(line.unitPriceKurus / parts) * count;
  return amountKurus >= low && amountKurus <= high;
}

// Prices include VAT. Per rate: how much of the total is VAT, rounded once per rate (not per line,
// so rounding never adds up). e-Adisyon wants this split on every bill.
export function vatBreakdown(lines: readonly BillLine[]): { rate: number; totalKurus: number; vatKurus: number }[] {
  const byRate = new Map<number, number>();
  for (const line of lines) {
    if (line.voided) continue;
    byRate.set(line.vatRate, (byRate.get(line.vatRate) ?? 0) + lineTotal(line));
  }
  return [...byRate]
    .sort(([a], [b]) => a - b)
    .map(([rate, totalKurus]) => ({ rate, totalKurus, vatKurus: Math.round((totalKurus * rate) / (100 + rate)) }));
}
