import { HttpException, type ExecutionContext } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import type { Env } from "../config/env";
import { byIp, type RateLimitRule } from "./rate-limit.decorator";
import { RateLimitGuard, waitText } from "./rate-limit.guard";
import type { Hit, RateLimiterService } from "./rate-limiter.service";

const rule: RateLimitRule = { name: "test", limit: 2, windowSec: 60, key: byIp };
const config = { get: () => undefined } as unknown as ConfigService<Env, true>;

function setup(hit: () => Promise<Hit>) {
  const reflector = { get: () => [rule] } as unknown as Reflector;
  const guard = new RateLimitGuard(reflector, { hit } as unknown as RateLimiterService, config);
  const setHeader = vi.fn();
  const context = {
    getType: () => "http",
    getHandler: () => () => {},
    switchToHttp: () => ({
      getRequest: () => ({ headers: {}, socket: { remoteAddress: "10.0.0.1" } }),
      getResponse: () => ({ setHeader }),
    }),
  } as unknown as ExecutionContext;
  return { run: () => guard.canActivate(context), setHeader };
}

describe("RateLimitGuard", () => {
  it("lets requests through up to the limit, then refuses with Retry-After", async () => {
    let count = 0;
    const { run, setHeader } = setup(async () => ({ count: ++count, resetInMs: 42_500 }));
    await expect(run()).resolves.toBe(true);
    await expect(run()).resolves.toBe(true);
    const refused = await run().catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(HttpException);
    expect((refused as HttpException).getStatus()).toBe(429);
    expect(setHeader).toHaveBeenCalledWith("Retry-After", "43");
  });

  it("lets the request through when Redis fails or doesn't answer", async () => {
    await expect(setup(() => Promise.reject(new Error("down"))).run()).resolves.toBe(true);
    const started = Date.now();
    await expect(setup(() => new Promise<Hit>(() => {})).run()).resolves.toBe(true);
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

it("waitText says seconds, then whole minutes", () => {
  expect(waitText(45)).toBe("45 saniye");
  expect(waitText(61)).toBe("2 dakika");
});
