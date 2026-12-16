import { z } from "zod";
import { vatRateSchema } from "./menu.js";

export const MAX_LINE_QUANTITY = 20;
export const MAX_ORDER_LINES = 30;

// --- Guest requests ---

// Ids and counts only: names and prices are the server's business
export const placeOrderSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.uuid(),
        modifierIds: z.array(z.uuid()).max(50),
        quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
      }),
    )
    .min(1)
    .max(MAX_ORDER_LINES),
  // The total on the guest's screen. Never used as the price, only compared with the real one.
  expectedTotalKurus: z.number().int().min(0),
});

export const joinTableSchema = z.object({ code: z.string().regex(/^[0-9]{4}$/, "4 haneli kodu girin") });

// --- Responses ---

// WAITING and REJECTED are about approval; the rest is how far the food is
export const orderStateSchema = z.enum([
  "WAITING",
  "REJECTED",
  "RECEIVED",
  "PREPARING",
  "READY",
  "SERVED",
  "CANCELLED",
]);

const orderItemSchema = z.object({
  id: z.uuid(),
  // Which dish on the menu: its photo is looked up there
  menuItemId: z.uuid(),
  name: z.string(),
  quantity: z.number().int(),
  choices: z.array(z.string()),
  unitPriceKurus: z.number().int(),
  isCancelled: z.boolean(),
});
export const guestOrderSchema = z.object({
  id: z.uuid(),
  state: orderStateSchema,
  createdAt: z.iso.datetime(),
  // Cancelled items are not counted
  totalKurus: z.number().int(),
  items: z.array(orderItemSchema),
});

// Where this phone stands at this table
export const guestTableStateSchema = z.object({
  // Admitted phones order without approval and see the code to share with friends
  isAdmitted: z.boolean(),
  joinCode: z.string().nullable(),
  // The table is open and its code still works: this phone can join by typing it
  canJoin: z.boolean(),
  orders: z.array(guestOrderSchema),
});

// A refusal the phone has to react to, sent with 409. `message` is ready to show.
export const orderRefusalSchema = z.discriminatedUnion("reason", [
  z.object({
    reason: z.literal("MENU_CHANGED"),
    message: z.string(),
    problems: z.array(
      z.object({ line: z.number().int(), problem: z.enum(["NOT_ON_MENU", "SOLD_OUT", "CHOICES_INVALID"]) }),
    ),
  }),
  z.object({ reason: z.literal("PRICE_CHANGED"), message: z.string(), totalKurus: z.number().int() }),
  z.object({ reason: z.literal("ORDER_WAITING"), message: z.string() }),
  z.object({ reason: z.literal("SESSION_REQUIRED"), message: z.string() }),
  z.object({ reason: z.literal("WRONG_CODE"), message: z.string() }),
  z.object({ reason: z.literal("CODE_LOCKED"), message: z.string() }),
]);

// --- Staff ---

export const openCheckSchema = z.object({ tableId: z.uuid() });

export const checkSchema = z.object({
  id: z.uuid(),
  tableId: z.uuid(),
  tableName: z.string(),
  joinCode: z.string(),
  openedAt: z.iso.datetime(),
});
export const staffOrderSchema = guestOrderSchema.extend({
  tableId: z.uuid(),
  tableName: z.string(),
  items: z.array(orderItemSchema.extend({ vatRate: vatRateSchema })),
});
export const staffOrdersSchema = z.object({ checks: z.array(checkSchema), orders: z.array(staffOrderSchema) });

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type JoinTableInput = z.infer<typeof joinTableSchema>;
export type OpenCheckInput = z.infer<typeof openCheckSchema>;
export type OrderState = z.infer<typeof orderStateSchema>;
export type GuestOrder = z.infer<typeof guestOrderSchema>;
export type GuestTableState = z.infer<typeof guestTableStateSchema>;
export type OrderRefusal = z.infer<typeof orderRefusalSchema>;
export type Check = z.infer<typeof checkSchema>;
export type StaffOrder = z.infer<typeof staffOrderSchema>;
export type StaffOrders = z.infer<typeof staffOrdersSchema>;
