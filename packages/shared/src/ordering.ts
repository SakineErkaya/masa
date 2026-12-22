import { z } from "zod";
import type { Role } from "./auth.js";
import { stationSchema, vatRateSchema } from "./menu.js";

export const MAX_LINE_QUANTITY = 20;
export const MAX_ORDER_LINES = 30;
// "Soğansız", "sos ayrı": a word for the kitchen, not a letter
export const MAX_NOTE_LENGTH = 140;

// --- Guest requests ---

// Ids and counts only: names and prices are the server's business
export const placeOrderSchema = z.object({
  lines: z
    .array(
      z.object({
        itemId: z.uuid(),
        modifierIds: z.array(z.uuid()).max(50),
        quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
        // Free text for the kitchen; the server tidies it (spaces, line breaks) and drops it if empty
        note: z.string().max(MAX_NOTE_LENGTH).optional(),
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
  note: z.string().nullable(),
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

// "Garson çağır" or "Hesap iste". A bill request also does what a waiter call does.
export const waiterCallReasonSchema = z.enum(["WAITER", "BILL"]);
export const callWaiterSchema = z.object({ reason: waiterCallReasonSchema });
// The table's open call, as every phone at the table sees it
export const guestCallSchema = z.object({ reason: waiterCallReasonSchema, createdAt: z.iso.datetime() });

// The sitting this phone was part of has just ended: what it ordered, for the thank-you screen.
// No prices: the table may have split the bill any way.
export const guestClosedSchema = z.object({
  closedAt: z.iso.datetime(),
  items: z.array(z.object({ menuItemId: z.uuid(), name: z.string(), quantity: z.number().int() })),
});

// Where this phone stands at this table
export const guestTableStateSchema = z.object({
  // Admitted phones order without approval and see the code to share with friends
  isAdmitted: z.boolean(),
  joinCode: z.string().nullable(),
  // The table is open and its code still works: this phone can join by typing it
  canJoin: z.boolean(),
  orders: z.array(guestOrderSchema),
  // Null when nobody at the table is waiting for staff
  call: guestCallSchema.nullable(),
  // Set for a while after this phone's table was closed, until it orders again
  closed: guestClosedSchema.nullable(),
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

// Who may do what with orders. The API refuses by these lists, the panel hides buttons by them.
export const ORDER_DECIDERS = ["OWNER", "MANAGER", "WAITER", "CASHIER"] as const satisfies Role[];
// Closing means "paid" (billing checks nothing is left), so not for waiters; same as PAYMENT_TAKERS
export const CHECK_CLOSERS = ["OWNER", "MANAGER", "CASHIER"] as const satisfies Role[];

export const itemStatusSchema = z.enum(["NEW", "FIRED", "READY", "SERVED", "VOID"]);
export type ItemStatus = z.infer<typeof itemStatusSchema>;
export type ItemStep = Exclude<ItemStatus, "NEW">;

const STEP_ROLES: Record<ItemStep, readonly Role[]> = {
  // Waiters too: drinks often never pass through the kitchen
  FIRED: ["OWNER", "MANAGER", "WAITER", "KITCHEN"],
  READY: ["OWNER", "MANAGER", "WAITER", "KITCHEN"],
  // Kitchen too: whoever runs the pass hands plates over
  SERVED: ["OWNER", "MANAGER", "WAITER", "CASHIER", "KITCHEN"],
  // Takes money off the bill
  VOID: ["OWNER", "MANAGER"],
};
export const canSetItemStatus = (role: Role, status: ItemStep) => STEP_ROLES[status].includes(role);
export const canDecideOrders = (role: Role) => (ORDER_DECIDERS as readonly Role[]).includes(role);
export const canCloseChecks = (role: Role) => (CHECK_CLOSERS as readonly Role[]).includes(role);

// Everyone who walks the floor; the kitchen doesn't go to tables
export const WAITER_CALL_HANDLERS = ["OWNER", "MANAGER", "WAITER", "CASHIER"] as const satisfies Role[];
export const canHandleWaiterCalls = (role: Role) => (WAITER_CALL_HANDLERS as readonly Role[]).includes(role);

export const waiterCallSchema = z.object({
  id: z.uuid(),
  tableId: z.uuid(),
  tableName: z.string(),
  reason: waiterCallReasonSchema,
  createdAt: z.iso.datetime(),
});
export const waiterCallsSchema = z.object({ calls: z.array(waiterCallSchema) });

// Several items at once: "everything in this order is ready" is one tap and one request
export const setItemStatusSchema = z.object({
  itemIds: z
    .array(z.uuid())
    .min(1)
    .max(MAX_ORDER_LINES)
    .transform((ids) => [...new Set(ids)]),
  status: itemStatusSchema.exclude(["NEW"]),
  // The state the screen saw. Needed to go back (READY to FIRED); otherwise only forward moves count.
  from: itemStatusSchema.optional(),
});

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
  items: z.array(orderItemSchema.extend({ vatRate: vatRateSchema, station: stationSchema, status: itemStatusSchema })),
});
export const staffOrdersSchema = z.object({
  // The server's clock: waiting times stay right on a tablet whose own clock is off
  now: z.iso.datetime(),
  checks: z.array(checkSchema),
  orders: z.array(staffOrderSchema),
});

// --- Kitchen ---

// One accepted order on the kitchen screen. No prices: the kitchen cooks, it doesn't bill.
export const kitchenItemSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  quantity: z.number().int(),
  choices: z.array(z.string()),
  note: z.string().nullable(),
  station: stationSchema,
  status: itemStatusSchema,
  readyAt: z.iso.datetime().nullable(),
  servedAt: z.iso.datetime().nullable(),
});
export const kitchenTicketSchema = z.object({
  orderId: z.uuid(),
  tableId: z.uuid(),
  tableName: z.string(),
  // The kitchen's clock starts when the order is approved, not when the guest sent it
  acceptedAt: z.iso.datetime(),
  items: z.array(kitchenItemSchema),
});
// Every accepted order of the open tables, finished ones too: the screen picks what is still
// open and what was finished last ("Son biten").
export const kitchenTicketsSchema = z.object({
  now: z.iso.datetime(),
  tickets: z.array(kitchenTicketSchema),
});

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type JoinTableInput = z.infer<typeof joinTableSchema>;
export type SetItemStatusInput = z.infer<typeof setItemStatusSchema>;
export type OpenCheckInput = z.infer<typeof openCheckSchema>;
export type OrderState = z.infer<typeof orderStateSchema>;
export type GuestOrder = z.infer<typeof guestOrderSchema>;
export type GuestTableState = z.infer<typeof guestTableStateSchema>;
export type GuestCall = z.infer<typeof guestCallSchema>;
export type GuestClosed = z.infer<typeof guestClosedSchema>;
export type WaiterCallReason = z.infer<typeof waiterCallReasonSchema>;
export type CallWaiterInput = z.infer<typeof callWaiterSchema>;
export type WaiterCall = z.infer<typeof waiterCallSchema>;
export type OrderRefusal = z.infer<typeof orderRefusalSchema>;
export type Check = z.infer<typeof checkSchema>;
export type StaffOrder = z.infer<typeof staffOrderSchema>;
export type StaffOrders = z.infer<typeof staffOrdersSchema>;
export type KitchenItem = z.infer<typeof kitchenItemSchema>;
export type KitchenTicket = z.infer<typeof kitchenTicketSchema>;
export type KitchenTickets = z.infer<typeof kitchenTicketsSchema>;
