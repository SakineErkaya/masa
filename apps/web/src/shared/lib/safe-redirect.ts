const PLACEHOLDER_ORIGIN = "http://placeholder.invalid";

// Allows only same-site paths for ?next= redirects (prevents open redirects).
// Parsing with URL mirrors what the browser does: "//evil.com", "/\evil.com" and
// "/\t/evil.com" all resolve to another origin and are rejected.
export function safeRedirectPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value?.startsWith("/")) return fallback;
  const url = new URL(value, PLACEHOLDER_ORIGIN);
  if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;
  return url.pathname + url.search + url.hash;
}
