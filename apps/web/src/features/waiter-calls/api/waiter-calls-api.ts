import { waiterCallsSchema } from "@repo/shared/ordering";
import { z } from "zod";
import { apiFetch } from "@/shared/api";

export const waiterCallsApi = {
  list: () => apiFetch("/waiter-calls", waiterCallsSchema, { cache: "no-store" }),
  resolve: (id: string) => apiFetch(`/waiter-calls/${id}/resolve`, z.undefined(), { method: "POST" }),
};
