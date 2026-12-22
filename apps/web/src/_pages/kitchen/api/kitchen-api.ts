import { menuSchema } from "@repo/shared/menu";
import { kitchenTicketsSchema, type ItemStatus, type ItemStep } from "@repo/shared/ordering";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

export const kitchenApi = {
  list: () => apiFetch("/kitchen/tickets", kitchenTicketsSchema, { cache: "no-store" }),
  // `from` is needed only to go back (READY to FIRED)
  setItemStatus: (itemIds: string[], status: ItemStep, from?: ItemStatus) =>
    apiFetch("/orders/items/status", z.undefined(), jsonBody({ itemIds, status, from })),
  menu: () => apiFetch("/menu", menuSchema, { cache: "no-store" }),
  setAvailability: (itemId: string, isAvailable: boolean) =>
    apiFetch(`/menu/items/${itemId}/availability`, z.undefined(), {
      ...jsonBody({ isAvailable }),
      method: "PUT",
    }),
  // A paired tablet only: ends its pairing and clears its cookies
  unpair: () => apiFetch("/auth/device/logout", z.undefined(), { method: "POST" }),
};
