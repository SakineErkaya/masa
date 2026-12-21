import type { Bill } from "@repo/shared/billing";
import { splitKurus } from "@repo/shared/money";

export type BillLine = Bill["lines"][number];

// One square on a line: a whole portion, or one part of a shared one (½ of a köfte)
export type Portion = {
  id: string;
  lineId: string;
  amountKurus: number;
  // 1 for a whole portion, otherwise how many parts its portion was split into
  parts: number;
  paid: boolean;
};

// Shares the cashier made on this screen and nobody paid yet: per line, how many parts each
// split portion has. They live in the browser only; once a part is paid the server knows it.
export type LocalSplits = Readonly<Record<string, readonly number[]>>;

/**
 * The squares of one line, rebuilt from what the server says was paid of it.
 * Order: whole portions paid, portions shared and partly paid (by number of parts), portions
 * split here, then whole open portions. Paid parts take the first (larger by a kuruş) shares
 * of their portion, so the open squares add up to what is left of the line.
 *
 * Two different shares of one line (½ of one köfte, ⅓ of another) are drawn as best as
 * possible: the amounts come from the server either way.
 */
export function portionsOf(line: BillLine, splits: LocalSplits = {}): Portion[] {
  if (line.voided) return [];
  const result: Portion[] = [];
  let index = 0;
  const free = () => line.quantity - index;

  const wholePaid = line.paid.filter((p) => p.parts === 1).reduce((sum, p) => sum + p.count, 0);
  for (let i = 0; i < Math.min(wholePaid, line.quantity); i++) result.push(whole(line, index++, true));

  // Parts paid per kind of share, smallest first: 2 parts of ½, then 1 part of ⅓...
  const paidParts = new Map<number, number>();
  for (const p of line.paid) if (p.parts > 1) paidParts.set(p.parts, (paidParts.get(p.parts) ?? 0) + p.count);
  for (const [parts, count] of [...paidParts].sort(([a], [b]) => a - b)) {
    let left = count;
    while (left > 0 && free() > 0) {
      const paidHere = Math.min(left, parts);
      result.push(...shared(line, index++, parts, paidHere));
      left -= paidHere;
    }
  }

  for (const parts of splits[line.id] ?? []) {
    if (free() === 0) break;
    result.push(...shared(line, index++, parts, 0));
  }
  while (free() > 0) result.push(whole(line, index++, false));
  return result;
}

const whole = (line: BillLine, index: number, paid: boolean): Portion => ({
  id: `${line.id}:${index}`,
  lineId: line.id,
  amountKurus: line.unitPriceKurus,
  parts: 1,
  paid,
});

function shared(line: BillLine, index: number, parts: number, paidCount: number): Portion[] {
  return splitKurus(line.unitPriceKurus, parts).map((amountKurus, k) => ({
    id: `${line.id}:${index}/${k}`,
    lineId: line.id,
    amountKurus,
    parts,
    paid: k < paidCount,
  }));
}

// A whole open portion can still be shared; a line paid in full can't
export const canShare = (portions: readonly Portion[]) => portions.some((p) => p.parts === 1 && !p.paid);

// The fraction drawn in a part's square
export const PART_LABEL: Record<number, string> = { 2: "½", 3: "⅓", 4: "¼" };
export const partLabel = (parts: number) => PART_LABEL[parts] ?? `1/${parts}`;
