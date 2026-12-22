import { z } from "zod";
import { itemStatusSchema } from "./ordering.js";

// Live updates. Events are thin: they say what changed (ids), and a screen that cares asks the
// API for the current state. The same order of events never has to be replayed into a list.

const orderPayload = z.object({ orderId: z.uuid() });
const acceptedPayload = z.object({ orderId: z.uuid(), checkId: z.uuid() });
const checkPayload = z.object({ checkId: z.uuid() });
// A payment taken or undone at the cash desk
const paymentPayload = z.object({ checkId: z.uuid(), paymentId: z.uuid() });
// One event per table: a guest only hears about their own table's items
const itemsPayload = z.object({ itemIds: z.array(z.uuid()).min(1), status: itemStatusSchema });
const callPayload = z.object({ callId: z.uuid() });

// type + payload, without the parts the server adds when it stores the event
export const eventDraftSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ORDER_PLACED"), payload: orderPayload }),
  z.object({ type: z.literal("ORDER_ACCEPTED"), payload: acceptedPayload }),
  z.object({ type: z.literal("ORDER_REJECTED"), payload: orderPayload }),
  z.object({ type: z.literal("ITEMS_STATUS_CHANGED"), payload: itemsPayload }),
  z.object({ type: z.literal("CHECK_OPENED"), payload: checkPayload }),
  z.object({ type: z.literal("CHECK_CLOSED"), payload: checkPayload }),
  z.object({ type: z.literal("PAYMENT_RECORDED"), payload: paymentPayload }),
  z.object({ type: z.literal("PAYMENT_VOIDED"), payload: paymentPayload }),
  // A phone called staff (or turned its call into a bill request); a call was closed
  z.object({ type: z.literal("WAITER_CALLED"), payload: callPayload }),
  z.object({ type: z.literal("WAITER_CALL_RESOLVED"), payload: callPayload }),
]);

export const realtimeEventSchema = z.intersection(
  eventDraftSchema,
  z.object({
    // 1, 2, 3... per restaurant, without gaps: a screen that sees 7 after 5 knows it missed 6
    seq: z.number().int().positive(),
    tableId: z.uuid().nullable(),
  }),
);

export type EventDraft = z.infer<typeof eventDraftSchema>;
export type RealtimeEvent = z.infer<typeof realtimeEventSchema>;
export type RealtimeEventType = EventDraft["type"];

// --- Connecting ---

// The ticket opens one connection within 30 seconds. url null: connect to the page's own host
// on the API port (local development and phones on the same network).
export const realtimeTicketSchema = z.object({ ticket: z.string().min(1), url: z.url().nullable() });

// Sent by the server on connecting ("hello") and every 30 seconds ("seq"): the last number given
// out. A screen behind it asks for what it missed.
export const seqMessageSchema = z.object({ seq: z.number().int().min(0) });

// GET /events?after=N. reset: too much was missed (or the log was cleaned), so the screen reloads
// everything and continues from seq.
export const MAX_REPLAYED_EVENTS = 500;
export const missedEventsSchema = z.discriminatedUnion("reset", [
  z.object({ reset: z.literal(false), seq: z.number().int().min(0), events: z.array(realtimeEventSchema) }),
  z.object({ reset: z.literal(true), seq: z.number().int().min(0) }),
]);

export type RealtimeTicket = z.infer<typeof realtimeTicketSchema>;
export type MissedEvents = z.infer<typeof missedEventsSchema>;
