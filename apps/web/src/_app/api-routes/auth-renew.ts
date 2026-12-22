import { AUTH_COOKIES } from "@repo/shared/auth";
import { NextResponse, type NextRequest } from "next/server";
import { visitorHeaders } from "@/shared/api/index.server";
import { API_URL } from "@/shared/config";
import { safeRedirectPath } from "@/shared/lib";

// The refresh cookies are set on /api/auth: deleting one needs the same path
const REFRESH_PATH = "/api/auth";

// A person's session first, then a kitchen tablet's: on a tablet where a manager is also signed
// in, the manager's session is the one that counts (the same order as the kitchen page).
const SESSIONS = [
  { cookie: AUTH_COOKIES.refresh, endpoint: "/api/auth/refresh" },
  { cookie: AUTH_COOKIES.device, endpoint: "/api/auth/device/refresh" },
] as const;

// GET /api/auth/renew?next=/some/page
// Served by Next, not the API: route handlers win over the /api/* rewrite. The browser sends the
// refresh cookies here because their path is /api/auth. We trade one for new cookies at the API and
// send the visitor back where they were going; with none left, a person goes to the login page and
// a kitchen screen to the pairing page.
export async function GET(request: NextRequest) {
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"));
  const start = new URL(next.startsWith("/kitchen") ? "/kitchen/bagla" : "/login", request.url);
  start.searchParams.set("next", next);
  const dead: string[] = [];

  for (const { cookie, endpoint } of SESSIONS) {
    const token = request.cookies.get(cookie)?.value;
    if (!token) continue;
    let apiResponse: Response;
    try {
      apiResponse = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        // The visitor's IP too: refresh is rate limited per visitor, not per web server
        headers: { ...visitorHeaders(request.headers), cookie: `${cookie}=${token}` },
        cache: "no-store",
      });
    } catch {
      // API unreachable: the next page will surface the problem when the visitor tries again
      return NextResponse.redirect(start);
    }
    if (apiResponse.ok) {
      const response = NextResponse.redirect(new URL(next, request.url));
      // Pass the API's new cookies through untouched (same flags, paths and lifetimes)
      for (const set of apiResponse.headers.getSetCookie()) response.headers.append("set-cookie", set);
      return response;
    }
    // Revoked or expired: dropped below, so we stop retrying it
    dead.push(cookie);
  }

  const response = NextResponse.redirect(start);
  for (const name of dead) response.cookies.delete({ name, path: REFRESH_PATH });
  return response;
}
