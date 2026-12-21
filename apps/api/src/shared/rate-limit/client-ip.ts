import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";

// Set by the web app's /api proxy (apps/web/proxy.ts), never by browsers
export const CLIENT_IP_HEADER = "x-masa-client-ip";
export const PROXY_SECRET_HEADER = "x-masa-proxy-secret";

const sameSecret = (given: string, expected: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // Constant time, so the answer's timing doesn't give the secret away letter by letter
  return a.length === b.length && timingSafeEqual(a, b);
};

// Who sent this request, for rate limits. The visitor's IP from the web proxy is believed only
// with the shared secret; anything else is counted by the address that connected to us.
export function clientIp(req: Request, proxySecret: string | undefined): string {
  const forwarded = req.headers[CLIENT_IP_HEADER];
  const secret = req.headers[PROXY_SECRET_HEADER];
  if (proxySecret && typeof forwarded === "string" && typeof secret === "string" && sameSecret(secret, proxySecret)) {
    return forwarded.trim().slice(0, 64);
  }
  return req.socket.remoteAddress ?? "unknown";
}
