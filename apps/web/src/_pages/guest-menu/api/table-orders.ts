import { guestTableStateSchema, type PlaceOrderInput, type WaiterCallReason } from "@repo/shared/ordering";
import { realtimeTicketSchema } from "@repo/shared/realtime";
import { apiFetch, jsonBody } from "@/shared/api";

// A table as its QR code names it
export type TableAddress = { slug: string; code: string };

const pathOf = ({ slug, code }: TableAddress) =>
  `/public/restaurants/${encodeURIComponent(slug)}/tables/${encodeURIComponent(code)}`;

// Every call answers with where this phone now stands at the table
export const fetchTableState = (table: TableAddress) =>
  apiFetch(`${pathOf(table)}/state`, guestTableStateSchema, { cache: "no-store" });

// Gives the phone its cookie; harmless when it already has one
export const startSession = (table: TableAddress) =>
  apiFetch(`${pathOf(table)}/session`, guestTableStateSchema, { method: "POST" });

export const joinTable = (table: TableAddress, code: string) =>
  apiFetch(`${pathOf(table)}/join`, guestTableStateSchema, jsonBody({ code }));

export function placeOrder(table: TableAddress, idempotencyKey: string, order: PlaceOrderInput) {
  const init = jsonBody(order);
  return apiFetch(`${pathOf(table)}/orders`, guestTableStateSchema, {
    ...init,
    headers: { ...init.headers, "idempotency-key": idempotencyKey },
  });
}

// "Garson" and "Hesap": one open call per table, a bill request wins over a plain call
export const callWaiter = (table: TableAddress, reason: WaiterCallReason) =>
  apiFetch(`${pathOf(table)}/call`, guestTableStateSchema, jsonBody({ reason }));

// "Vazgeç": takes the table's call back, whichever phone made it
export const cancelCall = (table: TableAddress) =>
  apiFetch(`${pathOf(table)}/call`, guestTableStateSchema, { method: "DELETE" });

// Live updates of this table; needs the phone's session (it has one once it has sent an order or called a waiter)
export const getTableTicket = (table: TableAddress) =>
  apiFetch(`${pathOf(table)}/ticket`, realtimeTicketSchema, { method: "POST" });
