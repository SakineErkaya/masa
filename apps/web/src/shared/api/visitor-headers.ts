// The API counts rate limits per visitor. Requests reach it from this server (the /api rewrite,
// Server Components, the renew route), so it would see one address for everybody. These headers
// carry the visitor's IP, with a secret only the two servers know (PROXY_SECRET), so the API
// believes it. Never imported by browser code: PROXY_SECRET is a server variable.
export const CLIENT_IP_HEADER = "x-masa-client-ip";
export const PROXY_SECRET_HEADER = "x-masa-proxy-secret";

// On Vercel, x-forwarded-for is written by Vercel itself (a value sent by the browser is
// replaced), so its first entry is the visitor
export function visitorIp(headers: Headers): string | null {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || null;
}

// Nothing without a secret or an address: the API then counts by the address that connected
export function visitorHeaders(incoming: Headers): Record<string, string> {
  const secret = process.env.PROXY_SECRET;
  const ip = visitorIp(incoming);
  return secret && ip ? { [CLIENT_IP_HEADER]: ip, [PROXY_SECRET_HEADER]: secret } : {};
}

// A copy of the incoming headers that carries ours instead of any the browser made up
export function withVisitorHeaders(incoming: Headers): Headers {
  const headers = new Headers(incoming);
  headers.delete(CLIENT_IP_HEADER);
  headers.delete(PROXY_SECRET_HEADER);
  for (const [name, value] of Object.entries(visitorHeaders(incoming))) headers.set(name, value);
  return headers;
}
