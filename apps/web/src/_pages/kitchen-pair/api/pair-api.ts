import { deviceProfileSchema } from "@repo/shared/device";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

export const pairApi = {
  pair: (code: string) => apiFetch("/auth/device/pair", deviceProfileSchema, jsonBody({ code })),
  // A person signed in on this tablet: once it is a kitchen tablet, their session must not take over
  endPersonalSession: () => apiFetch("/auth/logout", z.undefined(), { method: "POST" }),
};
