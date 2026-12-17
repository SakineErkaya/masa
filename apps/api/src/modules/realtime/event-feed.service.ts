import { Injectable } from "@nestjs/common";
import {
  MAX_REPLAYED_EVENTS,
  missedEventsSchema,
  realtimeEventSchema,
  type MissedEvents,
  type RealtimeEvent,
} from "@repo/shared/realtime";
import { PrismaService } from "../../shared/prisma/prisma.service";
import type { StoredEvent } from "../../shared/events/append-events";

// Reads the restaurant's event log: where it stands, and what a screen missed
@Injectable()
export class EventFeedService {
  constructor(private readonly prisma: PrismaService) {}

  // The last number given out and committed; 0 before the first event
  async currentSeq(restaurantId: string): Promise<number> {
    const counter = await this.prisma
      .forTenant(restaurantId)
      .eventCounter.findUnique({ where: { restaurantId }, select: { lastSeq: true } });
    return counter?.lastSeq ?? 0;
  }

  async missedSince(restaurantId: string, after: number): Promise<MissedEvents> {
    // The counter first, then the events up to it: a committed counter means its events are
    // committed too (same transaction), so the list below has no holes. Read the other way round,
    // an event committed in between could make it look incomplete.
    const seq = await this.currentSeq(restaurantId);
    // after > seq: the screen remembers a log that no longer exists (database reset)
    if (after > seq || seq - after > MAX_REPLAYED_EVENTS) return { reset: true, seq };
    const rows = await this.prisma.forTenant(restaurantId).event.findMany({
      where: { restaurantId, seq: { gt: after, lte: seq } },
      orderBy: { seq: "asc" },
      select: { seq: true, type: true, tableId: true, payload: true },
    });
    // Fewer than expected: old events were cleaned away
    if (rows.length !== seq - after) return { reset: true, seq };
    return missedEventsSchema.parse({ reset: false, seq, events: rows });
  }
}

// What goes over the wire: the restaurant is implied by the room
export function toWire({ restaurantId: _, ...event }: StoredEvent): RealtimeEvent {
  return realtimeEventSchema.parse(event);
}
