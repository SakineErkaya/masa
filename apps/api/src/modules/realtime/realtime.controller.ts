import { Controller, Get, HttpCode, Post, Query } from "@nestjs/common";
import { z } from "zod";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { VerifiedAccessToken } from "../identity/access-token";
import { CurrentUser } from "../identity/current-user.decorator";
import { EventFeedService } from "./event-feed.service";
import { TicketService } from "./ticket.service";

const missedQuerySchema = z.object({ after: z.coerce.number().int().min(0) });

// Every member: the kitchen needs live updates as much as the floor
@Controller()
export class RealtimeController {
  constructor(
    private readonly tickets: TicketService,
    private readonly feed: EventFeedService,
  ) {}

  // Asked through the web app's /api proxy, where the login cookie goes. The connection then
  // ends when this login does, and the screen asks again (after a silent refresh).
  @Post("realtime/ticket")
  @HttpCode(200)
  ticket(@CurrentUser() user: VerifiedAccessToken) {
    const { restaurantId, sub: userId, role } = user;
    return this.tickets.grant({ type: "staff", restaurantId, userId, role }, user.exp);
  }

  @Get("events")
  missed(
    @CurrentUser() user: VerifiedAccessToken,
    @Query(new ZodValidationPipe(missedQuerySchema)) { after }: z.infer<typeof missedQuerySchema>,
  ) {
    return this.feed.missedSince(user.restaurantId, after);
  }
}
