import { AUTH_COOKIES } from "@repo/shared/auth";
import type { CookieOptions, Response } from "express";
import { DEVICE_TOKEN_TTL_MS } from "./devices.service";
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_MS } from "./token.service";

export const ACCESS_COOKIE = AUTH_COOKIES.access;
export const REFRESH_COOKIE = AUTH_COOKIES.refresh;
export const DEVICE_COOKIE = AUTH_COOKIES.device;
// The refresh token is only sent to /api/auth/*, not with every API request (prefix set in app.setup.ts)
const REFRESH_PATH = "/api/auth";

function base(secure: boolean): CookieOptions {
  // httpOnly: invisible to JS (XSS); Lax: not sent on cross-site POSTs (CSRF); Secure in production only
  return { httpOnly: true, sameSite: "lax", secure };
}

export function setAuthCookies(res: Response, tokens: { accessToken: string; refreshToken: string }, secure: boolean) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...base(secure), path: "/", maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000 });
  res.cookie(REFRESH_COOKIE, tokens.refreshToken, { ...base(secure), path: REFRESH_PATH, maxAge: REFRESH_TOKEN_TTL_MS });
}

// Browsers only clear a cookie when path (and flags) match the ones it was set with
export function clearAuthCookies(res: Response, secure: boolean) {
  res.clearCookie(ACCESS_COOKIE, { ...base(secure), path: "/" });
  res.clearCookie(REFRESH_COOKIE, { ...base(secure), path: REFRESH_PATH });
}

// A kitchen tablet: the same access cookie (type "device" inside), its own refresh cookie, so a
// person signing in on the same browser doesn't end the tablet's pairing and the other way round
export function setDeviceCookies(res: Response, tokens: { accessToken: string; deviceToken: string }, secure: boolean) {
  res.cookie(ACCESS_COOKIE, tokens.accessToken, { ...base(secure), path: "/", maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000 });
  res.cookie(DEVICE_COOKIE, tokens.deviceToken, { ...base(secure), path: REFRESH_PATH, maxAge: DEVICE_TOKEN_TTL_MS });
}

export function clearDeviceCookies(res: Response, secure: boolean) {
  res.clearCookie(ACCESS_COOKIE, { ...base(secure), path: "/" });
  res.clearCookie(DEVICE_COOKIE, { ...base(secure), path: REFRESH_PATH });
}
