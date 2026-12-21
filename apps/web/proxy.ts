import { AUTH_COOKIES } from "@repo/shared/auth";
import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only (per the Next.js auth guide): is there an access cookie at all?
// The real check happens in the page via requireSession(), which asks the API.
// No access cookie usually means it expired (15 min), so try a silent renew first.
export function proxy(request: NextRequest) {
  if (request.cookies.has(AUTH_COOKIES.access)) return NextResponse.next();

  const renew = new URL("/api/auth/renew", request.url);
  renew.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(renew);
}

export const config = {
  // Signed-in areas only. Login/register are left out on purpose: redirecting them based on a
  // cookie that might be invalid could bounce between /login and /dashboard forever.
  matcher: ["/dashboard/:path*", "/kitchen/:path*"],
};
