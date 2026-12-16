import "server-only";
import { AUTH_COOKIES } from "@repo/shared/auth";
import { cookies } from "next/headers";
import type { z } from "zod";
import { API_URL } from "@/shared/config";
import { request } from "./request";

// Server side (Server Components, route handlers): there is no browser origin, so call the API
// directly and forward the caller's access token. Only that cookie is sent: the API needs nothing else.
export async function serverApiFetch<S extends z.ZodType>(path: string, schema: S, init: RequestInit = {}) {
  const token = (await cookies()).get(AUTH_COOKIES.access)?.value;
  const headers = new Headers(init.headers);
  if (token) headers.set("cookie", `${AUTH_COOKIES.access}=${token}`);
  // Per-user data: never cache across requests
  return request(`${API_URL}/api${path}`, schema, { ...init, headers, cache: "no-store" });
}

// For pages open to guests: no cookie is read or sent, so staff see exactly what a guest sees
export function publicApiFetch<S extends z.ZodType>(path: string, schema: S) {
  // Not cached: a dish marked sold out must show as sold out to the next guest right away
  return request(`${API_URL}/api${path}`, schema, { cache: "no-store" });
}
