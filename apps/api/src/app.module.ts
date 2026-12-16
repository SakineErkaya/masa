import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { FloorModule } from "./modules/floor/floor.module";
import { HealthModule } from "./modules/health/health.module";
import { IdentityModule } from "./modules/identity/identity.module";
import { MenuModule } from "./modules/menu/menu.module";
import { OrderingModule } from "./modules/ordering/ordering.module";
import { TenancyModule } from "./modules/tenancy/tenancy.module";
import { validateEnv } from "./shared/config/env";
import { PrismaModule } from "./shared/prisma/prisma.module";

// Composition root: wires shared infrastructure and feature modules, owns no routes
@Module({
  imports: [
    // Scripts run from apps/api, the shared .env lives at the monorepo root
    ConfigModule.forRoot({ isGlobal: true, envFilePath: "../../.env", validate: validateEnv }),
    PrismaModule,
    HealthModule,
    IdentityModule,
    TenancyModule,
    MenuModule,
    FloorModule,
    OrderingModule,
  ],
})
export class AppModule {}
