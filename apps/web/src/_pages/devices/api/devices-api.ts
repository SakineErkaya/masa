import { devicesSchema, pairingSchema } from "@repo/shared/device";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

export const devicesApi = {
  list: () => apiFetch("/devices", devicesSchema, { cache: "no-store" }),
  createPairing: (name: string) => apiFetch("/devices/pairings", pairingSchema, jsonBody({ name })),
  revoke: (id: string) => apiFetch(`/devices/${id}`, z.undefined(), { method: "DELETE" }),
};
