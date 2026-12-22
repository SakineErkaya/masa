import { z } from "zod";
import type { Role } from "./auth.js";
import { paymentMethodSchema } from "./billing.js";

// Revenue is the owner's and the manager's business, not the rest of the staff's
export const SALES_VIEWERS = ["OWNER", "MANAGER"] as const satisfies readonly Role[];
export const canSeeSales = (role: Role) => (SALES_VIEWERS as readonly Role[]).includes(role);

// How far back the dashboard looks: two months of days (a month and the one before it), and
// the last month for the lists
export const SALES_DAYS = 60;
export const SALES_LIST_DAYS = 30;

// One day in the restaurant's time zone. Revenue is VAT included, from the checks closed that day.
export const dailySalesSchema = z.object({
  date: z.iso.date(),
  revenueKurus: z.number().int(),
  checkCount: z.number().int(),
});

export const salesReportSchema = z.object({
  // So far today; the days below end yesterday, a day that isn't over would always look like a drop
  today: z.object({
    date: z.iso.date(),
    revenueKurus: z.number().int(),
    checkCount: z.number().int(),
    openCheckCount: z.number().int(),
    // What the open tables have ordered so far, paid or not
    openTotalKurus: z.number().int(),
  }),
  // SALES_DAYS days, oldest first, every day present (0 when nothing closed)
  days: z.array(dailySalesSchema),
  // The last SALES_LIST_DAYS days, by portions sold
  topItems: z.array(
    z.object({ menuItemId: z.uuid(), name: z.string(), quantity: z.number().int(), revenueKurus: z.number().int() }),
  ),
  // Payments taken in the last SALES_LIST_DAYS days, voided ones left out
  paymentMethods: z.array(z.object({ method: paymentMethodSchema, amountKurus: z.number().int(), count: z.number().int() })),
  // From approval to ready, the middle value (half the dishes were faster): one forgotten
  // "ready" tap would pull an average far off
  prepTime: z.object({ medianMinutes: z.number().nullable(), itemCount: z.number().int() }),
});

export type DailySales = z.infer<typeof dailySalesSchema>;
export type SalesReport = z.infer<typeof salesReportSchema>;
