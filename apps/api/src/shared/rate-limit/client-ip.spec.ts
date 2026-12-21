import type { Request } from "express";
import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

const SECRET = "s".repeat(40);
const request = (headers: Record<string, string>) =>
  ({ headers, socket: { remoteAddress: "10.0.0.9" } }) as unknown as Request;

describe("clientIp", () => {
  it("believes the web proxy's visitor IP when the secret matches", () => {
    const req = request({ "x-masa-client-ip": "85.1.2.3", "x-masa-proxy-secret": SECRET });
    expect(clientIp(req, SECRET)).toBe("85.1.2.3");
  });

  it("ignores the header with a wrong or missing secret, or when none is set up", () => {
    expect(clientIp(request({ "x-masa-client-ip": "85.1.2.3", "x-masa-proxy-secret": "wrong" }), SECRET)).toBe("10.0.0.9");
    expect(clientIp(request({ "x-masa-client-ip": "85.1.2.3" }), SECRET)).toBe("10.0.0.9");
    expect(clientIp(request({ "x-masa-client-ip": "85.1.2.3", "x-masa-proxy-secret": SECRET }), undefined)).toBe(
      "10.0.0.9",
    );
  });
});
