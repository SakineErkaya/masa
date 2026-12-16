import { checkSchema, staffOrdersSchema, type ItemStep } from "@repo/shared/ordering";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

const post: RequestInit = { method: "POST" };

export const ordersApi = {
  list: () => apiFetch("/orders", staffOrdersSchema, { cache: "no-store" }),
  accept: (id: string) => apiFetch(`/orders/${id}/accept`, z.undefined(), post),
  reject: (id: string) => apiFetch(`/orders/${id}/reject`, z.undefined(), post),
  setItemStatus: (itemIds: string[], status: ItemStep) =>
    apiFetch("/orders/items/status", z.undefined(), jsonBody({ itemIds, status })),
  openCheck: (tableId: string) => apiFetch("/checks", checkSchema, jsonBody({ tableId })),
  closeCheck: (id: string) => apiFetch(`/checks/${id}/close`, z.undefined(), post),
};
