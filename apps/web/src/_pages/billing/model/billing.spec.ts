import type { Bill } from "@repo/shared/billing";
import { describe, expect, it } from "vitest";
import { billChange, paidFor } from "./bill-change";
import { draftPayment, likelyNotes, pressKey, replan, startSplit } from "./payment";
import { canShare, portionsOf, type BillLine } from "./portions";

const KOFTE = 29_500;

function line(over: Partial<BillLine> = {}): BillLine {
  return {
    id: "kofte",
    name: "Köfte",
    choices: [],
    unitPriceKurus: KOFTE,
    quantity: 3,
    vatRate: 10,
    voided: false,
    totalKurus: 3 * KOFTE,
    paidKurus: 0,
    leftKurus: 3 * KOFTE,
    paid: [],
    ...over,
  };
}
const shape = (portions: ReturnType<typeof portionsOf>) =>
  portions.map((p) => `${p.parts === 1 ? "1" : `${p.parts}`}${p.paid ? "✓" : ""}`);
const open = (portions: ReturnType<typeof portionsOf>) =>
  portions.filter((p) => !p.paid).reduce((sum, p) => sum + p.amountKurus, 0);

describe("portionsOf", () => {
  it("draws one square per portion, paid ones first", () => {
    const portions = portionsOf(line({ paid: [{ amountKurus: KOFTE, parts: 1, count: 1 }] }));
    expect(shape(portions)).toEqual(["1✓", "1", "1"]);
    expect(portions.map((p) => p.id)).toEqual(["kofte:0", "kofte:1", "kofte:2"]);
  });

  it("splits a portion paid in part, and the open parts add up to what is left of the line", () => {
    // 295,00 in 2: 147,50 each. One half paid.
    const paid = [{ amountKurus: 14_750, parts: 2, count: 1 }];
    const portions = portionsOf(line({ paid, paidKurus: 14_750, leftKurus: 3 * KOFTE - 14_750 }));
    expect(shape(portions)).toEqual(["2✓", "2", "1", "1"]);
    expect(open(portions)).toBe(3 * KOFTE - 14_750);
  });

  it("gives the larger kuruş shares to the parts paid first", () => {
    // 100,00 in 3: 33,34 / 33,33 / 33,33
    const one = line({ unitPriceKurus: 10_000, quantity: 1, paid: [{ amountKurus: 3_334, parts: 3, count: 1 }] });
    const portions = portionsOf(one);
    expect(portions.map((p) => [p.amountKurus, p.paid])).toEqual([
      [3_334, true],
      [3_333, false],
      [3_333, false],
    ]);
  });

  it("uses more than one portion when more parts were paid than one portion has", () => {
    const portions = portionsOf(line({ paid: [{ amountKurus: 3 * 14_750, parts: 2, count: 3 }] }));
    expect(shape(portions)).toEqual(["2✓", "2✓", "2✓", "2", "1"]);
  });

  it("applies the cashier's own splits to open portions only", () => {
    const portions = portionsOf(line({ paid: [{ amountKurus: KOFTE, parts: 1, count: 2 }] }), { kofte: [3, 2] });
    // Only one portion is left, so only the first split fits
    expect(shape(portions)).toEqual(["1✓", "1✓", "3", "3", "3"]);
    expect(canShare(portions)).toBe(false);
  });

  it("has nothing for a cancelled line", () => {
    expect(portionsOf(line({ voided: true }))).toEqual([]);
  });
});

describe("draftPayment", () => {
  const portions = portionsOf(line(), { kofte: [2] });
  const [halfA, , wholeB, wholeC] = portions;

  it("pays picked squares, whole ones and parts in separate allocations of their line", () => {
    const draft = draftPayment({ remainingKurus: 100_000, picked: [halfA!, wholeB!, wholeC!], typed: null, plan: null });
    expect(draft).toEqual({
      kind: "items",
      amountKurus: 14_750 + 2 * KOFTE,
      count: 3,
      allocations: [
        { orderItemId: "kofte", amountKurus: 14_750, parts: 2, count: 1 },
        { orderItemId: "kofte", amountKurus: 2 * KOFTE, parts: 1, count: 2 },
      ],
    });
  });

  it("pays what is left as an amount when the picked items are more than the table owes", () => {
    // An earlier ÷ 3 share paid part of the table without belonging to any line
    const draft = draftPayment({ remainingKurus: 20_000, picked: [wholeB!], typed: null, plan: null });
    expect(draft).toMatchObject({ kind: "items", amountKurus: 20_000, allocations: [] });
  });

  it("falls back to a typed amount, the next share, then all that is left", () => {
    expect(draftPayment({ remainingKurus: 10_000, picked: [], typed: "2500", plan: null })).toEqual({
      kind: "typed",
      amountKurus: 2_500,
    });
    // Never more than what is left
    expect(draftPayment({ remainingKurus: 10_000, picked: [], typed: "99999", plan: null }).amountKurus).toBe(10_000);
    expect(draftPayment({ remainingKurus: 10_000, picked: [], typed: "", plan: null }).amountKurus).toBe(0);
    const plan = startSplit(10_000, 3);
    expect(draftPayment({ remainingKurus: 10_000, picked: [], typed: null, plan })).toMatchObject({
      kind: "share",
      amountKurus: 3_334,
    });
    expect(draftPayment({ remainingKurus: 10_000, picked: [], typed: null, plan: null })).toEqual({
      kind: "all",
      amountKurus: 10_000,
    });
  });
});

describe("equal split", () => {
  it("shares a new remainder among those still to pay", () => {
    const paidOne = { shares: [3_334, 3_333, 3_333], done: 1 };
    // Nothing changed: the same plan
    expect(replan(paidOne, 6_666)).toBe(paidOne);
    // 20,00 more was ordered
    expect(replan(paidOne, 8_666)).toEqual({ shares: [3_334, 4_333, 4_333], done: 1 });
  });
});

describe("cash", () => {
  it("offers the exact sum and round notes above it", () => {
    expect(likelyNotes(18_750)).toEqual([18_750, 20_000, 50_000, 100_000]);
    expect(likelyNotes(20_000)).toEqual([20_000, 50_000, 100_000]);
  });

  it("types kuruş on the keypad", () => {
    expect(["2", "5", "0", "0"].reduce(pressKey, "")).toBe("2500");
    expect(pressKey("0", "0")).toBe("");
    expect(pressKey("2500", "⌫")).toBe("250");
    expect(pressKey("12345678", "9")).toBe("12345678");
  });
});

describe("billChange", () => {
  const bill = (over: Partial<Bill> = {}): Bill => ({
    checkId: "c",
    tableId: "t",
    tableName: "Masa 4",
    openedAt: "2026-12-21T10:00:00.000Z",
    version: 3,
    totalKurus: KOFTE,
    paidKurus: 0,
    remainingKurus: KOFTE,
    lines: [line({ quantity: 1 })],
    payments: [],
    vat: [],
    ...over,
  });

  it("tells about new lines someone else added", () => {
    const ayran = line({ id: "ayran", name: "Ayran", quantity: 2 });
    const after = bill({ version: 4, lines: [line({ quantity: 1 }), ayran], remainingKurus: KOFTE + 9_000 });
    expect(billChange(bill(), after)).toEqual({
      tableName: "Masa 4",
      added: ["2 Ayran"],
      beforeKurus: KOFTE,
      afterKurus: KOFTE + 9_000,
    });
  });

  it("stays quiet for the same version, another table or nothing that matters", () => {
    expect(billChange(bill(), bill())).toBeNull();
    expect(billChange(bill(), bill({ checkId: "other", version: 9 }))).toBeNull();
    expect(billChange(bill(), bill({ version: 4 }))).toBeNull();
  });

  it("says what a payment paid for", () => {
    const payment = {
      id: "p",
      method: "CARD" as const,
      amountKurus: 0,
      tenderedKurus: null,
      createdAt: "2026-12-21T10:00:00.000Z",
      voidedAt: null,
      allocations: [
        { orderItemId: "kofte", amountKurus: KOFTE, parts: 1, count: 2 },
        { orderItemId: "kofte", amountKurus: 14_750, parts: 2, count: 1 },
      ],
    };
    expect(paidFor(payment, [line()])).toBe("2 Köfte, ½ Köfte");
    expect(paidFor({ ...payment, allocations: [] }, [line()])).toBeNull();
  });
});
