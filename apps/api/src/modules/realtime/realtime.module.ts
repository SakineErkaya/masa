import { hkdfSync } from "node:crypto";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import type { Env } from "../../shared/config/env";
import { EventFeedService } from "./event-feed.service";
import { RealtimeController } from "./realtime.controller";
import { RealtimeGateway } from "./realtime.gateway";
import { TicketService, TICKET_TTL_SECONDS } from "./ticket.service";

@Module({
  imports: [
    // Tickets get a key of their own, derived from JWT_SECRET (no extra secret to manage). Signed
    // with the login key, a ticket would also pass as a login for its 30 seconds.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: Buffer.from(hkdfSync("sha256", config.get("JWT_SECRET", { infer: true }), "", "masa realtime ticket", 32)),
        signOptions: { algorithm: "HS256", expiresIn: TICKET_TTL_SECONDS },
        verifyOptions: { algorithms: ["HS256"] },
      }),
    }),
  ],
  controllers: [RealtimeController],
  providers: [TicketService, EventFeedService, RealtimeGateway],
  // For the guest ticket endpoint, which lives with the guest's session (ordering)
  exports: [TicketService],
})
export class RealtimeModule {}
