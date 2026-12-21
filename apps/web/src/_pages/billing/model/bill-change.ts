import type { Bill } from "@repo/shared/billing";
import { partLabel } from "./portions";

// What someone else changed while the cashier was on this bill: shown once, then dismissed
export type BillChange = { tableName: string; added: string[]; beforeKurus: number; afterKurus: number };

// Our own payments come back as the new bill, so a newer version on a refresh is someone else's
export function billChange(before: Bill, after: Bill): BillChange | null {
  if (before.checkId !== after.checkId || after.version <= before.version) return null;
  const known = new Set(before.lines.map((line) => line.id));
  const added = after.lines.filter((line) => !known.has(line.id)).map((line) => `${line.quantity} ${line.name}`);
  if (added.length === 0 && before.remainingKurus === after.remainingKurus) return null;
  return { tableName: after.tableName, added, beforeKurus: before.remainingKurus, afterKurus: after.remainingKurus };
}

// "Ayran, Ayran, ½ Köfte" → "2 Ayran, ½ Köfte"
export function summarize(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${count} ${name}` : name)).join(", ");
}

// What a payment paid for, in words: "2 Ayran, ½ Köfte", or null for an amount payment
export function paidFor(payment: Bill["payments"][number], lines: Bill["lines"]): string | null {
  if (payment.allocations.length === 0) return null;
  const names = payment.allocations.flatMap((a) => {
    const name = lines.find((line) => line.id === a.orderItemId)?.name ?? "Ürün";
    return Array.from({ length: a.count }, () => (a.parts > 1 ? `${partLabel(a.parts)} ${name}` : name));
  });
  return summarize(names);
}
