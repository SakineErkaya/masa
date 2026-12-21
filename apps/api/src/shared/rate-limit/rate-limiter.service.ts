import { Injectable } from "@nestjs/common";
import { RedisService } from "../redis/redis.service";

// Count, and start the window's clock on the first hit. One script runs as one step in Redis,
// so two requests can never both see "first" or leave a counter without an expiry.
const HIT = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then redis.call("PEXPIRE", KEYS[1], ARGV[1]) end
return { count, redis.call("PTTL", KEYS[1]) }
`;

export const RATE_LIMIT_PREFIX = "ratelimit:";

export type Hit = { count: number; resetInMs: number };

// Fixed window: at most `limit` hits per key in each window, counted in Redis so every API server
// shares the same numbers.
@Injectable()
export class RateLimiterService {
  constructor(private readonly redis: RedisService) {}

  async hit(key: string, windowMs: number): Promise<Hit> {
    const [count, resetInMs] = (await this.redis.eval(HIT, 1, RATE_LIMIT_PREFIX + key, windowMs)) as [number, number];
    return { count, resetInMs: Math.max(0, resetInMs) };
  }
}
