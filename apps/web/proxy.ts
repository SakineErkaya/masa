import { AUTH_COOKIES } from "@repo/shared/auth";
import { NextResponse, type NextRequest } from "next/server";
import { withVisitorHeaders } from "@/shared/api/index.server";

// Optimistic check only (per the Next.js auth guide): is there an access cookie at all?
// The real check happens in the page via requireSession(), which asks the API.
// No access cookie usually means it expired (15 min), so try a silent renew first.
export function proxy(request: NextRequest) {
  // Calls to the API: no sign-in check here (the API does it), only who the visitor is, for its rate limits
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.next({ request: { headers: withVisitorHeaders(request.headers) } });
  }
  // Where a kitchen tablet pairs itself: it has no session yet, by definition
  if (request.nextUrl.pathname === "/kitchen/bagla") return NextResponse.next();
  if (request.cookies.has(AUTH_COOKIES.access)) return NextResponse.next();

  const renew = new URL("/api/auth/renew", request.url);
  renew.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(renew);
}

export const config = {
  // Signed-in areas only. Login/register are left out on purpose: redirecting them based on a
  // cookie that might be invalid could bounce between /login and /dashboard forever.
  // /api: see above.
  matcher: ["/dashboard/:path*", "/kitchen/:path*", "/api/:path*"],
};
