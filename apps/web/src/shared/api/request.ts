import type { z } from "zod";
import { toApiError } from "./api-error";

// Turns an HTTP response into either validated data or an ApiError.
// The schema checks the API's response at runtime, not just at compile time.
async function parseResponse<S extends z.ZodType>(res: Response, schema: S): Promise<z.infer<S>> {
  if (!res.ok) throw await toApiError(res);
  // 204 No Content (e.g. logout) has no body to parse
  return schema.parse(res.status === 204 ? undefined : await res.json());
}

export async function request<S extends z.ZodType>(url: string, schema: S, init: RequestInit = {}): Promise<z.infer<S>> {
  return parseResponse(await fetch(url, init), schema);
}

// A 401 here means "wrong credentials" or "no session yet", not "access token expired"
const NO_RENEW_PATHS = new Set(["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"]);

// Single flight: while one refresh is running, every other expired request waits for it.
// Two parallel refreshes would send the same refresh token twice, which the API treats as
// token theft and answers by revoking the whole session.
let renewing: Promise<boolean> | null = null;

function renewSession(): Promise<boolean> {
  renewing ??= fetch("/api/auth/refresh", { method: "POST" })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

function redirectToLogin() {
  const next = window.location.pathname + window.location.search;
  window.location.assign(`/login?next=${encodeURIComponent(next)}`);
}

// Browser side: same-origin /api path, forwarded to the API by next.config.ts rewrites.
// Cookies ride along automatically. The access token lives 15 minutes, so a page left open
// gets a 401 on its next call: renew the session once, retry once, else back to the login page.
// (init.body must be replayable, e.g. the string from jsonBody(), for the retry.)
export async function apiFetch<S extends z.ZodType>(path: string, schema: S, init: RequestInit = {}): Promise<z.infer<S>> {
  const url = `/api${path}`;
  const res = await fetch(url, init);
  if (res.status !== 401 || NO_RENEW_PATHS.has(path)) return parseResponse(res, schema);

  if (await renewSession()) return parseResponse(await fetch(url, init), schema);
  redirectToLogin();
  // Still reject, so the caller stops (e.g. a form leaves its pending state)
  return parseResponse(res, schema);
}

// JSON body helper for forms: apiFetch("/auth/login", schema, jsonBody(values))
export function jsonBody(body: unknown): RequestInit {
  return { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}
