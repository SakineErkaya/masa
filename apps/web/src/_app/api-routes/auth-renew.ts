import { AUTH_COOKIES } from "@repo/shared/auth";
import { NextResponse, type NextRequest } from "next/server";
import { visitorHeaders } from "@/shared/api/index.server";
import { API_URL } from "@/shared/config";
import { safeRedirectPath } from "@/shared/lib";

// GET /api/auth/renew?next=/some/page
// Served by Next, not the API: route handlers win over the /api/* rewrite. The browser sends the
// refresh cookie here because its path is /api/auth. We trade it for new cookies at the API and
// send the user back where they were going, or to the login page if the session is over.
export async function GET(request: NextRequest) {
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"));
  const login = new URL("/login", request.url);
  login.searchParams.set("next", next);

  const refreshToken = request.cookies.get(AUTH_COOKIES.refresh)?.value;
  if (!refreshToken) return NextResponse.redirect(login);

  let apiResponse: Response;
  try {
    apiResponse = await fetch(`${API_URL}/api/auth/refresh`, {
      method: "POST",
      // The visitor's IP too: refresh is rate limited per visitor, not per web server
      headers: { ...visitorHeaders(request.headers), cookie: `${AUTH_COOKIES.refresh}=${refreshToken}` },
      cache: "no-store",
    });
  } catch {
    // API unreachable: the login page will surface the problem when the user tries again
    return NextResponse.redirect(login);
  }

  if (!apiResponse.ok) {
    const response = NextResponse.redirect(login);
    // Revoked or expired: drop the dead cookie so we stop retrying it (path must match how it was set)
    response.cookies.delete({ name: AUTH_COOKIES.refresh, path: "/api/auth" });
    return response;
  }

  const response = NextResponse.redirect(new URL(next, request.url));
  // Pass the API's new cookies through untouched (same flags, paths and lifetimes)
  for (const cookie of apiResponse.headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}
