import { afterEach, describe, expect, it, vi } from "vitest";
import { visitorHeaders, visitorIp, withVisitorHeaders } from "./visitor-headers";

afterEach(() => vi.unstubAllEnvs());

describe("visitor headers", () => {
  it("takes the first address Vercel put in x-forwarded-for", () => {
    expect(visitorIp(new Headers({ "x-forwarded-for": "85.1.2.3, 76.76.21.21" }))).toBe("85.1.2.3");
    expect(visitorIp(new Headers({ "x-real-ip": "85.1.2.3" }))).toBe("85.1.2.3");
    expect(visitorIp(new Headers())).toBeNull();
  });

  it("sends the IP with the secret, or nothing without one", () => {
    const incoming = new Headers({ "x-forwarded-for": "85.1.2.3" });
    expect(visitorHeaders(incoming)).toEqual({});
    vi.stubEnv("PROXY_SECRET", "s".repeat(40));
    expect(visitorHeaders(incoming)).toEqual({ "x-masa-client-ip": "85.1.2.3", "x-masa-proxy-secret": "s".repeat(40) });
  });

  it("drops headers a browser made up, even when there is no secret to replace them", () => {
    const forged = new Headers({ "x-masa-client-ip": "1.1.1.1", "x-masa-proxy-secret": "guess", cookie: "a=b" });
    const headers = withVisitorHeaders(forged);
    expect(headers.get("x-masa-client-ip")).toBeNull();
    expect(headers.get("x-masa-proxy-secret")).toBeNull();
    expect(headers.get("cookie")).toBe("a=b");
  });
});
