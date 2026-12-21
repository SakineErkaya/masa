import { Reflector } from "@nestjs/core";
import type { Request } from "express";

// One limit on a route: at most `limit` requests per `windowSec` for each key. `key` says who is
// counted (the visitor's IP, the e-mail tried, the guest's phone); null skips the rule.
export type RateLimitRule = {
  name: string;
  limit: number;
  windowSec: number;
  key: (req: Request, ip: string) => string | null;
};

// @RateLimit([rule, ...]) on a route; every rule must pass
export const RateLimit = Reflector.createDecorator<RateLimitRule[]>();

// Who to count. Values are hashed before they become Redis keys, so no e-mail sits in Redis.
export const byIp = (_req: Request, ip: string) => ip;

export const byBodyField =
  (field: string) =>
  (req: Request): string | null => {
    const value: unknown = (req.body as Record<string, unknown> | undefined)?.[field];
    return typeof value === "string" && value.trim() ? value.trim().toLowerCase() : null;
  };

// A request without the cookie is still counted by IP through another rule
export const byCookie =
  (name: string) =>
  (req: Request): string | null => {
    const value: unknown = (req.cookies as Record<string, unknown> | undefined)?.[name];
    return typeof value === "string" && value ? value : null;
  };
