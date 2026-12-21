import type { Allocation } from "@repo/shared/billing";
import { splitKurus } from "@repo/shared/money";
import type { Portion } from "./portions";

// Equal split: the shares and how many are paid. Lives on this screen only.
export type SplitPlan = { shares: readonly number[]; done: number };

export type Draft =
  | { kind: "items"; amountKurus: number; allocations: Allocation[]; count: number }
  | { kind: "share"; amountKurus: number; plan: SplitPlan }
  | { kind: "typed"; amountKurus: number }
  | { kind: "all"; amountKurus: number };

// What the next payment is, from what the cashier picked. Picked squares win; then a typed
// amount, then the next equal share; with nothing chosen it is all that is left.
export function draftPayment(input: {
  remainingKurus: number;
  picked: readonly Portion[];
  typed: string | null;
  plan: SplitPlan | null;
}): Draft {
  const { remainingKurus: left, picked, typed, plan } = input;
  if (picked.length > 0) {
    const sum = picked.reduce((total, p) => total + p.amountKurus, 0);
    // Earlier amount payments belong to no line: the lines may add up to more than the table
    // still owes. Then this payment is what is left, as an amount.
    const allocations = sum <= left ? allocate(picked) : [];
    return { kind: "items", amountKurus: Math.min(sum, left), allocations, count: picked.length };
  }
  if (typed !== null) return { kind: "typed", amountKurus: Math.min(Number(typed || "0"), left) };
  if (plan) {
    const current = replan(plan, left);
    return { kind: "share", amountKurus: current.shares[current.done] ?? 0, plan: current };
  }
  return { kind: "all", amountKurus: left };
}

// Same line and same kind of share together: two whole ayrans are one allocation of count 2
function allocate(picked: readonly Portion[]): Allocation[] {
  const groups = new Map<string, Allocation>();
  for (const p of picked) {
    const key = `${p.lineId}|${p.parts}`;
    const group = groups.get(key) ?? { orderItemId: p.lineId, amountKurus: 0, parts: p.parts, count: 0 };
    group.amountKurus += p.amountKurus;
    group.count += 1;
    groups.set(key, group);
  }
  return [...groups.values()];
}

export const startSplit = (remainingKurus: number, people: number): SplitPlan => ({
  shares: splitKurus(remainingKurus, people),
  done: 0,
});

// The bill changed under an equal split (a new order, a payment undone): those still to pay
// share the new remainder; the shares already paid stay as they were
export function replan(plan: SplitPlan, remainingKurus: number): SplitPlan {
  const owed = plan.shares.slice(plan.done).reduce((total, s) => total + s, 0);
  if (owed === remainingKurus) return plan;
  const people = Math.max(1, plan.shares.length - plan.done);
  return { shares: [...plan.shares.slice(0, plan.done), ...splitKurus(Math.max(0, remainingKurus), people)], done: plan.done };
}

// Notes likely to be handed over: the exact sum, then round figures above it (50, 100, 200 ₺…)
export function likelyNotes(amountKurus: number): number[] {
  const rounds = [5_000, 10_000, 20_000, 50_000, 100_000].map((step) => Math.ceil(amountKurus / step) * step);
  return [...new Set([amountKurus, ...rounds])].slice(0, 4);
}

// The keypad types kuruş as digits: "2", "25", "2500" = 25,00 ₺
const MAX_DIGITS = 8;
export function pressKey(value: string, key: string): string {
  if (key === "⌫") return value.slice(0, -1);
  return (value + key).replace(/^0+/, "").slice(0, MAX_DIGITS);
}
