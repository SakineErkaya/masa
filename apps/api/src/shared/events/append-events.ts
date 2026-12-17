import type { EventDraft, RealtimeEvent } from "@repo/shared/realtime";
import type { Prisma } from "../../generated/prisma/client";

// What a service records: the shape is checked against the shared contract
export type NewEvent = EventDraft & {
  // Whose guests hear about it; leave out when no table is involved
  tableId?: string;
};

export type StoredEvent = RealtimeEvent & { restaurantId: string };

/**
 * Writes events next to the change they describe: call it inside tenantTransaction(), so they
 * commit or roll back together with that change (outbox).
 *
 * The numbers come from the restaurant's counter row. INSERT ... ON CONFLICT creates the row on
 * the first event and bumps it afterwards, in one statement. The row then stays locked until the
 * transaction ends: a second transaction waits here, so numbers never repeat, a rollback gives
 * its numbers back, and they become visible strictly in order.
 */
export async function appendEvents(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  events: NewEvent[],
): Promise<StoredEvent[]> {
  if (events.length === 0) return [];
  const [counter] = await tx.$queryRaw<{ lastSeq: number }[]>`
    INSERT INTO "EventCounter" ("restaurantId", "lastSeq")
    VALUES (${restaurantId}::uuid, ${events.length})
    ON CONFLICT ("restaurantId")
    DO UPDATE SET "lastSeq" = "EventCounter"."lastSeq" + EXCLUDED."lastSeq"
    RETURNING "lastSeq"`;
  if (!counter) throw new Error("Event counter returned no row");
  const first = counter.lastSeq - events.length + 1;
  const stored = events.map(
    (event, i): StoredEvent => ({ ...event, restaurantId, seq: first + i, tableId: event.tableId ?? null }),
  );
  await tx.event.createMany({ data: stored });
  return stored;
}
