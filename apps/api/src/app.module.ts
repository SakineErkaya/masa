import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { BillingModule } from "./modules/billing/billing.module";
import { FloorModule } from "./modules/floor/floor.module";
import { HealthModule } from "./modules/health/health.module";
import { IdentityModule } from "./modules/identity/identity.module";
import { MenuModule } from "./modules/menu/menu.module";
import { OrderingModule } from "./modules/ordering/ordering.module";
import { RealtimeModule } from "./modules/realtime/realtime.module";
import { ReportingModule } from "./modules/reporting/reporting.module";
import { TenancyModule } from "./modules/tenancy/tenancy.module";
import { validateEnv } from "./shared/config/env";
import { EventsModule } from "./shared/events/events.module";
import { PrismaModule } from "./shared/prisma/prisma.module";
import { RateLimitModule } from "./shared/rate-limit/rate-limit.module";
import { RedisModule } from "./shared/redis/redis.module";

// Composition root: wires shared infrastructure and feature modules, owns no routes
@Module({
  imports: [
    // Scripts run from apps/api, the shared .env lives at the monorepo root
    ConfigModule.forRoot({ isGlobal: true, envFilePath: "../../.env", validate: validateEnv }),
    PrismaModule,
    RedisModule,
    // Before IdentityModule: limits are counted before a token is checked
    RateLimitModule,
    EventsModule,
    HealthModule,
    IdentityModule,
    TenancyModule,
    MenuModule,
    FloorModule,
    OrderingModule,
    BillingModule,
    ReportingModule,
    RealtimeModule,
  ],
})
export class AppModule {}
