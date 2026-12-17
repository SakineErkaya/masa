import { missedEventsSchema, realtimeTicketSchema } from "@repo/shared/realtime";
import { apiFetch } from "@/shared/api";

// The staff side of live updates: any panel screen of the logged-in restaurant
export const staffLive = {
  getTicket: () => apiFetch("/realtime/ticket", realtimeTicketSchema, { method: "POST" }),
  fetchMissed: (after: number) => apiFetch(`/events?after=${after}`, missedEventsSchema, { cache: "no-store" }),
};
