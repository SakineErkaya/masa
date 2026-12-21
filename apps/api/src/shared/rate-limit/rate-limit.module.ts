import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { RateLimitGuard } from "./rate-limit.guard";
import { RateLimiterService } from "./rate-limiter.service";

// Limits are declared on the routes (@RateLimit); this module only counts and refuses
@Module({
  providers: [RateLimiterService, { provide: APP_GUARD, useClass: RateLimitGuard }],
})
export class RateLimitModule {}
