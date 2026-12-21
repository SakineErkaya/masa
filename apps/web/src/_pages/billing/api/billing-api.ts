import { billSchema, billsSchema, paymentResultSchema, type RecordPaymentInput } from "@repo/shared/billing";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

export const billingApi = {
  list: () => apiFetch("/bills", billsSchema, { cache: "no-store" }),
  bill: (checkId: string) => apiFetch(`/checks/${checkId}/bill`, billSchema, { cache: "no-store" }),
  // The key stays the same when a lost answer is retried: the API then takes the money once
  pay: (checkId: string, key: string, body: RecordPaymentInput) => {
    const init = jsonBody(body);
    return apiFetch(`/checks/${checkId}/payments`, paymentResultSchema, {
      ...init,
      headers: { ...init.headers, "idempotency-key": key },
    });
  },
  undo: (paymentId: string) => apiFetch(`/payments/${paymentId}/void`, billSchema, { method: "POST" }),
  close: (checkId: string) => apiFetch(`/checks/${checkId}/close`, z.undefined(), { method: "POST" }),
};
