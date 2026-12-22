import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError } from "./api-error";
import { apiFetch } from "./request";

const okSchema = z.object({ ok: z.boolean() });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Fake server: answers per URL; each handler sees how many times its URL was called
function fakeServer(routes: Record<string, (call: number) => Response | Promise<Response>>) {
  const calls: string[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const handler = routes[url];
    if (!handler) throw new Error(`unexpected request to ${url}`);
    return handler(calls.filter((c) => c === url).length);
  });
  vi.stubGlobal("fetch", fetchMock);
  return { calls, count: (url: string) => calls.filter((c) => c === url).length };
}

describe("apiFetch session renewal", () => {
  const assign = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("window", { location: { pathname: "/dashboard/menu", search: "?tab=1", assign } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    assign.mockReset();
  });

  it("renews an expired session once and retries the request", async () => {
    const server = fakeServer({
      "/api/menu": (call) => (call === 1 ? json(401, { message: "Unauthorized" }) : json(200, { ok: true })),
      "/api/auth/refresh": () => json(200, {}),
    });
    await expect(apiFetch("/menu", okSchema)).resolves.toEqual({ ok: true });
    expect(server.calls).toEqual(["/api/menu", "/api/auth/refresh", "/api/menu"]);
  });

  it("shares one refresh between requests that expire at the same time", async () => {
    let finishRefresh!: () => void;
    const server = fakeServer({
      "/api/a": (call) => (call === 1 ? json(401, {}) : json(200, { ok: true })),
      "/api/b": (call) => (call === 1 ? json(401, {}) : json(200, { ok: true })),
      "/api/c": (call) => (call === 1 ? json(401, {}) : json(200, { ok: true })),
      "/api/auth/refresh": () => new Promise((resolve) => (finishRefresh = () => resolve(json(200, {})))),
    });
    const pending = Promise.all(["/a", "/b", "/c"].map((path) => apiFetch(path, okSchema)));
    await vi.waitFor(() => expect(server.count("/api/auth/refresh")).toBe(1));
    finishRefresh();
    await expect(pending).resolves.toHaveLength(3);
    // A second refresh would reuse a rotated token and get the whole session revoked
    expect(server.count("/api/auth/refresh")).toBe(1);
  });

  it("sends the user to the login page, back to the current page, when renewal fails", async () => {
    fakeServer({
      "/api/menu": () => json(401, { message: "Unauthorized" }),
      "/api/auth/refresh": () => json(401, {}),
      "/api/auth/device/refresh": () => json(401, {}),
    });
    await expect(apiFetch("/menu", okSchema)).rejects.toMatchObject({ status: 401 });
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fdashboard%2Fmenu%3Ftab%3D1");
  });

  it("renews a kitchen tablet when there is no person's session", async () => {
    const server = fakeServer({
      "/api/kitchen/tickets": (call) => (call === 1 ? json(401, {}) : json(200, { ok: true })),
      "/api/auth/refresh": () => json(401, {}),
      "/api/auth/device/refresh": () => json(200, {}),
    });
    await expect(apiFetch("/kitchen/tickets", okSchema)).resolves.toEqual({ ok: true });
    expect(server.calls).toEqual([
      "/api/kitchen/tickets",
      "/api/auth/refresh",
      "/api/auth/device/refresh",
      "/api/kitchen/tickets",
    ]);
  });

  it("sends a kitchen screen to pairing when neither session renews", async () => {
    vi.stubGlobal("window", { location: { pathname: "/kitchen", search: "?ekran=bar", assign } });
    fakeServer({
      "/api/kitchen/tickets": () => json(401, {}),
      "/api/auth/refresh": () => json(401, {}),
      "/api/auth/device/refresh": () => json(401, {}),
    });
    await expect(apiFetch("/kitchen/tickets", okSchema)).rejects.toMatchObject({ status: 401 });
    expect(assign).toHaveBeenCalledWith("/kitchen/bagla?next=%2Fkitchen%3Fekran%3Dbar");
  });

  it("doesn't try to renew on login: a 401 there means wrong credentials", async () => {
    const server = fakeServer({ "/api/auth/login": () => json(401, { message: "Invalid credentials" }) });
    await expect(apiFetch("/auth/login", okSchema)).rejects.toBeInstanceOf(ApiError);
    expect(server.calls).toEqual(["/api/auth/login"]);
    expect(assign).not.toHaveBeenCalled();
  });

  it("passes other errors through untouched", async () => {
    const server = fakeServer({ "/api/menu": () => json(403, { message: "Forbidden" }) });
    await expect(apiFetch("/menu", okSchema)).rejects.toMatchObject({ status: 403, message: "Forbidden" });
    expect(server.calls).toEqual(["/api/menu"]);
  });
});
