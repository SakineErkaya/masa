import type { z } from "zod";
import { toApiError } from "./api-error";

// One place that turns an HTTP response into either validated data or an ApiError.
// The schema checks the API's response at runtime, not just at compile time.
export async function request<S extends z.ZodType>(url: string, schema: S, init: RequestInit = {}): Promise<z.infer<S>> {
  const res = await fetch(url, init);
  if (!res.ok) throw await toApiError(res);
  // 204 No Content (e.g. logout) has no body to parse
  return schema.parse(res.status === 204 ? undefined : await res.json());
}

// Browser side: same-origin /api path, forwarded to the API by next.config.ts rewrites.
// Cookies ride along automatically because the origin is the same.
export function apiFetch<S extends z.ZodType>(path: string, schema: S, init: RequestInit = {}) {
  return request(`/api${path}`, schema, init);
}

// JSON body helper for forms: apiFetch("/auth/login", schema, jsonBody(values))
export function jsonBody(body: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}
