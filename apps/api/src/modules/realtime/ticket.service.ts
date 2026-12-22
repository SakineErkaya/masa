import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import type { RealtimeTicket } from "@repo/shared/realtime";
import { z } from "zod";
import { Role } from "../../generated/prisma/enums";
import type { Env } from "../../shared/config/env";
import { RedisService } from "../../shared/redis/redis.service";

// Long enough to open a connection right after asking for it, too short to be worth stealing
export const TICKET_TTL_SECONDS = 30;
// A connection lives at most this long, then the screen asks for a new ticket. Asking again checks
// the login or the phone's session again, so a closed table or removed account drops out.
export const MAX_CONNECTION_SECONDS = 60 * 60;
// How long a used ticket is remembered: longer than it lives, with room for clock differences
const USED_TICKET_TTL_SECONDS = 2 * TICKET_TTL_SECONDS;

const until = z.number().int().positive();
const ticketSchema = z.discriminatedUnion("type", [
  // Staff hear everything of their restaurant: a person, or a paired kitchen tablet
  z.object({
    type: z.literal("staff"),
    restaurantId: z.uuid(),
    actorType: z.enum(["user", "device"]),
    actorId: z.uuid(),
    role: z.enum(Role),
    until,
  }),
  // A phone hears only its own table
  z.object({ type: z.literal("guest"), restaurantId: z.uuid(), tableId: z.uuid(), until }),
]);

export type Ticket = z.infer<typeof ticketSchema>;
// Omit on each member of the union separately (a plain Omit would merge them into one shape)
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type TicketRequest = DistributiveOmit<Ticket, "until">;

@Injectable()
export class TicketService {
  // Signs with its own key (see RealtimeModule): a ticket is never a login and a login never a ticket
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
    private readonly redis: RedisService,
  ) {}

  // What the ticket endpoints answer: the ticket and where to use it (null: the page's own host)
  async grant(request: TicketRequest, validUntil?: number): Promise<RealtimeTicket> {
    const url = this.config.get("REALTIME_URL", { infer: true }) ?? null;
    return { ticket: await this.issue(request, validUntil), url };
  }

  // validUntil: when the right behind it ends (the login's expiry); the connection ends then too
  issue(request: TicketRequest, validUntil = Number.POSITIVE_INFINITY): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const ticket = { ...request, until: Math.min(validUntil, now + MAX_CONNECTION_SECONDS) };
    // jwtid: the ticket's own id, so it can be used once
    return this.jwt.signAsync(ticket, { jwtid: randomUUID() });
  }

  // Null for anything that isn't a valid, unexpired, unused ticket of ours. Also null while
  // Redis is down: no connection without the one-use check (screens poll meanwhile).
  async verify(token: unknown): Promise<Ticket | null> {
    if (typeof token !== "string") return null;
    try {
      const payload = await this.jwt.verifyAsync<Record<string, unknown>>(token);
      const parsed = ticketSchema.safeParse(payload);
      if (!parsed.success || typeof payload["jti"] !== "string") return null;
      // NX: set only if missing, so exactly one connection gets "OK". Kept past the ticket's own
      // expiry, so it can't be replayed in its last seconds.
      const first = await this.redis.set(`realtime:ticket:${payload["jti"]}`, "1", "EX", USED_TICKET_TTL_SECONDS, "NX");
      return first === "OK" ? parsed.data : null;
    } catch {
      return null;
    }
  }
}
