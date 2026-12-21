import { z } from "zod";
import type { Role } from "./auth.js";
import { vatRateSchema } from "./menu.js";
import { MAX_LINE_QUANTITY } from "./ordering.js";

// Taking money and closing the table go together, so the same people do both
export const PAYMENT_TAKERS = ["OWNER", "MANAGER", "CASHIER"] as const satisfies Role[];
export const canTakePayments = (role: Role) => (PAYMENT_TAKERS as readonly Role[]).includes(role);

// A portion is shared by at most this many people (½ … 1/10)
export const MAX_SHARE_PARTS = 10;

export const paymentMethodSchema = z.enum(["CASH", "CARD"]);
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

// Money of a payment that went to one line. Whole portions: parts = 1, count = how many.
// A share: count of `parts` equal parts of one portion (½ = 1 of 2).
export const allocationSchema = z.object({
  orderItemId: z.uuid(),
  amountKurus: z.number().int().min(0),
  parts: z.number().int().min(1).max(MAX_SHARE_PARTS),
  count: z.number().int().min(1).max(MAX_LINE_QUANTITY),
});
export type Allocation = z.infer<typeof allocationSchema>;

// --- Staff requests ---

// Sent with an Idempotency-Key header: the same key twice is the same payment, so a retry after
// a lost answer never charges twice

export const recordPaymentSchema = z
  .object({
    // The bill's version the screen showed. Anything changed since (an order, another payment)
    // and the payment is refused, so nobody is charged against a total they never saw.
    version: z.number().int().min(0),
    method: paymentMethodSchema,
    amountKurus: z.number().int().min(1),
    // Cash handed over; the change is the difference
    tenderedKurus: z.number().int().min(1).optional(),
    // Empty: an amount (÷ 3, a typed sum) tied to no line
    allocations: z.array(allocationSchema).max(60).default([]),
  })
  .refine((p) => p.tenderedKurus === undefined || p.method === "CASH", {
    path: ["tenderedKurus"],
    message: "Verilen para yalnızca nakit ödemede olur.",
  })
  .refine((p) => p.tenderedKurus === undefined || p.tenderedKurus >= p.amountKurus, {
    path: ["tenderedKurus"],
    message: "Verilen para ödenecek tutardan az olamaz.",
  });
export type RecordPaymentInput = z.input<typeof recordPaymentSchema>;

// --- Staff views ---

export const billLineSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  choices: z.array(z.string()),
  unitPriceKurus: z.number().int(),
  quantity: z.number().int(),
  vatRate: vatRateSchema,
  // Cancelled lines are shown struck through and cost nothing
  voided: z.boolean(),
  totalKurus: z.number().int(),
  paidKurus: z.number().int(),
  leftKurus: z.number().int(),
  // What was paid of it and how, so the screen can draw paid portions and shares again
  paid: z.array(allocationSchema.omit({ orderItemId: true })),
});

export const paymentSchema = z.object({
  id: z.uuid(),
  method: paymentMethodSchema,
  amountKurus: z.number().int(),
  tenderedKurus: z.number().int().nullable(),
  createdAt: z.iso.datetime(),
  // Undone payments stay on the list, marked, so the desk can see what happened
  voidedAt: z.iso.datetime().nullable(),
  allocations: z.array(allocationSchema),
});

export const vatLineSchema = z.object({ rate: vatRateSchema, totalKurus: z.number().int(), vatKurus: z.number().int() });

const billTotals = {
  checkId: z.uuid(),
  tableId: z.uuid(),
  tableName: z.string(),
  openedAt: z.iso.datetime(),
  version: z.number().int(),
  totalKurus: z.number().int(),
  paidKurus: z.number().int(),
  // Below zero only when something already paid was cancelled: that payment must be undone
  remainingKurus: z.number().int(),
};

export const billSchema = z.object({
  ...billTotals,
  lines: z.array(billLineSchema),
  payments: z.array(paymentSchema),
  vat: z.array(vatLineSchema),
});
export type Bill = z.infer<typeof billSchema>;

// The cash desk's list: every open table and what it still owes
export const billsSchema = z.object({ bills: z.array(z.object(billTotals)) });
export type Bills = z.infer<typeof billsSchema>;

// Answer to a payment: the bill as it is now, and the change to hand back
export const paymentResultSchema = z.object({
  paymentId: z.uuid(),
  changeKurus: z.number().int().nullable(),
  bill: billSchema,
});
export type PaymentResult = z.infer<typeof paymentResultSchema>;
