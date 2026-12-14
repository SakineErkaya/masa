import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { HealthModule } from "./modules/health/health.module";
import { PrismaModule } from "./shared/prisma/prisma.module";

// Composition root: wires shared infrastructure and feature modules, owns no routes
@Module({
  imports: [
    // Scripts run from apps/api, the shared .env lives at the monorepo root
    ConfigModule.forRoot({ isGlobal: true, envFilePath: "../../.env" }),
    PrismaModule,
    HealthModule,
  ],
})
export class AppModule {}
