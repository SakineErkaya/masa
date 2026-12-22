import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import type { Env } from "../../shared/config/env";
import { MailModule } from "../../shared/mail/mail.module";
import { TenancyModule } from "../tenancy/tenancy.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { DeviceAuthController, DevicesController } from "./devices.controller";
import { DevicesService } from "./devices.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { PasswordResetService } from "./password-reset.service";
import { PasswordService } from "./password.service";
import { RolesGuard } from "./roles.guard";
import { ACCESS_TOKEN_TTL_SECONDS, TokenService } from "./token.service";

@Module({
  imports: [
    TenancyModule,
    MailModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get("JWT_SECRET", { infer: true }),
        signOptions: { algorithm: "HS256", expiresIn: ACCESS_TOKEN_TTL_SECONDS },
        // Pin the algorithm on verify: rejects "alg: none" and algorithm-confusion tokens
        verifyOptions: { algorithms: ["HS256"] },
      }),
    }),
  ],
  controllers: [AuthController, DeviceAuthController, DevicesController],
  providers: [
    AuthService,
    DevicesService,
    PasswordService,
    PasswordResetService,
    TokenService,
    // Global guards run in registration order: authenticate first, then authorize
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [PasswordService, TokenService],
})
export class IdentityModule {}
