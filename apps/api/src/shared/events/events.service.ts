import { Injectable } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { appendEvents, type NewEvent } from "./append-events";
import { EventBus } from "./event-bus";

export type RecordEvent = (event: NewEvent) => void;

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: EventBus,
  ) {}

  /**
   * tenantTransaction() that can tell what happened. Call record() for each change; the events
   * are stored at the very end of the transaction and published only after it commits, so a
   * listener never hears about a change that was rolled back.
   *
   * Stored last on purpose: the restaurant's counter row is locked from then until the commit,
   * so other changes of the same restaurant wait for that moment only, not for the whole work.
   */
  async transaction<T>(
    restaurantId: string,
    fn: (tx: Prisma.TransactionClient, record: RecordEvent) => Promise<T>,
  ): Promise<T> {
    const { result, stored } = await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const recorded: NewEvent[] = [];
      const result = await fn(tx, (event) => recorded.push(event));
      return { result, stored: await appendEvents(tx, restaurantId, recorded) };
    });
    this.bus.publish(stored);
    return result;
  }
}
