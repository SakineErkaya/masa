import { describe, expect, it } from "vitest";
import { billState, checkPayment, vatBreakdown, type Allocation, type BillLine } from "./bill";

const kofte: BillLine = { id: "kofte", unitPriceKurus: 38_500, quantity: 3, vatRate: 10, voided: false };
const kalamar: BillLine = { id: "kalamar", unitPriceKurus: 29_500, quantity: 1, vatRate: 10, voided: false };
const bira: BillLine = { id: "bira", unitPriceKurus: 22_000, quantity: 2, vatRate: 20, voided: false };
const lines = [kofte, kalamar, bira];
// 115500 + 29500 + 44000
const TOTAL = 189_000;

const whole = (line: BillLine, count = 1): Allocation => ({
  orderItemId: line.id, amountKurus: line.unitPriceKurus * count, parts: 1, count,
});
const share = (line: BillLine, amountKurus: number, parts: number, count = 1): Allocation => ({
  orderItemId: line.id, amountKurus, parts, count,
});

describe("billState", () => {
  it("adds up the bill and what each line still owes", () => {
    const bill = billState(lines, [{ amountKurus: 38_500 + 14_750, allocations: [whole(kofte), share(kalamar, 14_750, 2)] }]);
    expect(bill.totalKurus).toBe(TOTAL);
    expect(bill.paidKurus).toBe(53_250);
    expect(bill.remainingKurus).toBe(TOTAL - 53_250);
    expect(bill.lines.get("kofte")).toEqual({ totalKurus: 115_500, paidKurus: 38_500, leftKurus: 77_000 });
    expect(bill.lines.get("kalamar")?.leftKurus).toBe(14_750);
  });

  it("counts amount payments on the check, not on any line", () => {
    const bill = billState(lines, [{ amountKurus: 63_000, allocations: [] }]);
    expect(bill.remainingKurus).toBe(TOTAL - 63_000);
    expect(bill.lines.get("kofte")?.leftKurus).toBe(115_500);
  });

  it("leaves voided items off the bill", () => {
    const bill = billState([kofte, { ...bira, voided: true }], []);
    expect(bill.totalKurus).toBe(115_500);
    expect(bill.lines.has("bira")).toBe(false);
  });
});

describe("checkPayment", () => {
  const empty = billState(lines, []);

  it("accepts all of it, an equal share or a typed amount", () => {
    expect(checkPayment(empty, lines, { amountKurus: TOTAL, allocations: [] })).toBeNull();
    expect(checkPayment(empty, lines, { amountKurus: 63_000, allocations: [] })).toBeNull();
  });

  it("accepts items: whole portions and a share of one", () => {
    const allocations = [whole(kofte, 2), share(kalamar, 9_834, 3)];
    expect(checkPayment(empty, lines, { amountKurus: 77_000 + 9_834, allocations })).toBeNull();
  });

  it("accepts a whole portion and half of another from the same line", () => {
    const allocations = [whole(kofte), share(kofte, 19_250, 2)];
    expect(checkPayment(empty, lines, { amountKurus: 57_750, allocations })).toBeNull();
  });

  it("refuses nothing, and more than is left", () => {
    expect(checkPayment(empty, lines, { amountKurus: 0, allocations: [] })).toBe("NOTHING_TO_PAY");
    expect(checkPayment(empty, lines, { amountKurus: 10.5, allocations: [] })).toBe("NOTHING_TO_PAY");
    expect(checkPayment(empty, lines, { amountKurus: TOTAL + 1, allocations: [] })).toBe("MORE_THAN_REMAINING");
  });

  it("lets items follow an equal share, but never past what is left", () => {
    // Two of three equal shares paid: 126000 of 189000
    const bill = billState(lines, [{ amountKurus: 126_000, allocations: [] }]);
    expect(checkPayment(bill, lines, { amountKurus: 44_000, allocations: [whole(bira, 2)] })).toBeNull();
    expect(checkPayment(bill, lines, { amountKurus: 77_000, allocations: [whole(kofte, 2)] })).toBe("MORE_THAN_REMAINING");
  });

  it("refuses a line that is not on this bill or already paid", () => {
    expect(checkPayment(empty, lines, { amountKurus: 100, allocations: [{ orderItemId: "x", amountKurus: 100, parts: 1, count: 1 }] })).toBe("UNKNOWN_LINE");
    const paidKalamar = billState(lines, [{ amountKurus: 29_500, allocations: [whole(kalamar)] }]);
    expect(checkPayment(paidKalamar, lines, { amountKurus: 29_500, allocations: [whole(kalamar)] })).toBe("MORE_THAN_LINE");
    expect(checkPayment(empty, lines, { amountKurus: 154_000, allocations: [whole(kofte, 3), whole(kofte)] })).toBe("MORE_THAN_LINE");
  });

  it("refuses shares that don't add up", () => {
    // A whole portion at the wrong price
    expect(checkPayment(empty, lines, { amountKurus: 30_000, allocations: [{ ...whole(kofte), amountKurus: 30_000 }] })).toBe("SHARE_INVALID");
    // More than a third of a portion, or "3 of 3" instead of a whole one
    expect(checkPayment(empty, lines, { amountKurus: 9_900, allocations: [share(kalamar, 9_900, 3)] })).toBe("SHARE_INVALID");
    expect(checkPayment(empty, lines, { amountKurus: 29_500, allocations: [share(kalamar, 29_500, 3, 3)] })).toBe("SHARE_INVALID");
  });

  it("wants the amount to be exactly the items paid by item", () => {
    expect(checkPayment(empty, lines, { amountKurus: 40_000, allocations: [whole(kofte)] })).toBe("AMOUNT_NOT_ALLOCATIONS");
  });
});

describe("vatBreakdown", () => {
  it("shows the VAT inside the prices, once per rate", () => {
    expect(vatBreakdown(lines)).toEqual([
      // 145000 × 10/110 = 13181.8
      { rate: 10, totalKurus: 145_000, vatKurus: 13_182 },
      // 44000 × 20/120 = 7333.3
      { rate: 20, totalKurus: 44_000, vatKurus: 7_333 },
    ]);
  });
});
