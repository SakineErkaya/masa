import { createHash } from "node:crypto";
import { HttpException, HttpStatus, Injectable, Logger, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import type { Request, Response } from "express";
import type { Env } from "../config/env";
import { clientIp } from "./client-ip";
import { RateLimit } from "./rate-limit.decorator";
import { RateLimiterService } from "./rate-limiter.service";

// Redis normally answers in a millisecond; when it doesn't, the request goes on unlimited
const REDIS_WAIT_MS = 300;

const hashed = (value: string) => createHash("sha256").update(value).digest("base64url").slice(0, 22);

export const waitText = (seconds: number) =>
  seconds < 60 ? `${seconds} saniye` : `${Math.ceil(seconds / 60)} dakika`;

// Global (APP_GUARD): routes without @RateLimit pass untouched.
// Fails open: without Redis, ordering must go on (the same choice as the health check).
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);
  private readonly proxySecret: string | undefined;

  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: RateLimiterService,
    config: ConfigService<Env, true>,
  ) {
    this.proxySecret = config.get("PROXY_SECRET", { infer: true });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rules = this.reflector.get(RateLimit, context.getHandler());
    if (!rules?.length || context.getType() !== "http") return true;
    const req = context.switchToHttp().getRequest<Request>();
    const ip = clientIp(req, this.proxySecret);

    for (const rule of rules) {
      const id = rule.key(req, ip);
      if (id === null) continue;
      let hit;
      try {
        hit = await withTimeout(this.limiter.hit(`${rule.name}:${hashed(id)}`, rule.windowSec * 1000), REDIS_WAIT_MS);
      } catch (error) {
        this.logger.warn(`Rate limit skipped, Redis unavailable: ${(error as Error).message}`);
        return true;
      }
      if (hit.count > rule.limit) {
        const seconds = Math.max(1, Math.ceil(hit.resetInMs / 1000));
        context.switchToHttp().getResponse<Response>().setHeader("Retry-After", String(seconds));
        throw new HttpException(
          { statusCode: HttpStatus.TOO_MANY_REQUESTS, message: `Çok fazla deneme. ${waitText(seconds)} sonra tekrar deneyin.` },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    return true;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
