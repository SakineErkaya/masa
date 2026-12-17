"use client";

import {
  realtimeEventSchema,
  seqMessageSchema,
  type MissedEvents,
  type RealtimeEvent,
  type RealtimeTicket,
} from "@repo/shared/realtime";
import { useEffect, useRef, useState } from "react";
import { openLive } from "./live-connection";
import { onCurrentSeq, onEventSeq } from "./sequence";

export type LiveOptions = {
  // Off: no connection (e.g. a guest with nothing on the way)
  enabled: boolean;
  getTicket: () => Promise<RealtimeTicket>;
  // Staff: follow the numbers and ask for what was missed. Without it (guests, who hear only
  // their own table and so see gaps everywhere) the screen reloads on every (re)connect.
  fetchMissed?: (after: number) => Promise<MissedEvents>;
  // Something changed: in order, each once
  onEvents: (events: RealtimeEvent[]) => void;
  // Too much unknown: reload everything
  onResync: () => void;
};

// Live updates for a screen. isLive tells whether the connection is up, so the screen can poll
// more often while it isn't.
export function useLiveUpdates(options: LiveOptions): { isLive: boolean } {
  const [isLive, setIsLive] = useState(false);
  // The latest callbacks without reconnecting when they change
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  const { enabled } = options;
  useEffect(() => {
    if (!enabled) return;
    // Last number handled; null until the server's "hello"
    let last: number | null = null;
    // Events that arrived before "hello" (possible right after joining)
    const early: RealtimeEvent[] = [];
    let catchingUp = false;
    let again = false;

    // Single flight: a second gap noticed meanwhile runs one more round afterwards
    async function catchUp() {
      const fetchMissed = latest.current.fetchMissed;
      if (!fetchMissed || last === null) return;
      if (catchingUp) {
        again = true;
        return;
      }
      catchingUp = true;
      try {
        const missed = await fetchMissed(last);
        if (missed.reset) {
          last = missed.seq;
          latest.current.onResync();
        } else {
          const fresh = missed.events.filter((event) => event.seq > (last ?? 0));
          last = Math.max(last ?? 0, missed.seq);
          if (fresh.length > 0) latest.current.onEvents(fresh);
        }
      } catch {
        // The next event or heartbeat notices the gap again; polling covers the rest
      } finally {
        catchingUp = false;
        if (again) {
          again = false;
          void catchUp();
        }
      }
    }

    function handleEvent(event: RealtimeEvent) {
      if (!latest.current.fetchMissed) return latest.current.onEvents([event]);
      if (last === null) return void early.push(event);
      const action = onEventSeq(last, event.seq);
      if (action === "apply") {
        last = event.seq;
        latest.current.onEvents([event]);
      } else if (action === "catch-up") {
        void catchUp();
      }
    }

    function handleCurrent(seq: number) {
      if (last === null) {
        // First contact: the page's data may be older than this number, so load it once
        last = seq;
        latest.current.onResync();
        for (const event of early.splice(0)) handleEvent(event);
        return;
      }
      const action = onCurrentSeq(last, seq);
      if (action === "catch-up") void catchUp();
      if (action === "reset") {
        last = seq;
        latest.current.onResync();
      }
    }

    const close = openLive(() => latest.current.getTicket(), {
      onLive: setIsLive,
      onConnect: () => {
        // Guests don't follow numbers: whatever happened while away, load it
        if (!latest.current.fetchMissed) latest.current.onResync();
      },
      onMessage: (name, data) => {
        if (name === "event") {
          const event = realtimeEventSchema.safeParse(data);
          if (event.success) handleEvent(event.data);
        } else if (name === "hello" || name === "seq") {
          const message = seqMessageSchema.safeParse(data);
          if (message.success) handleCurrent(message.data.seq);
        }
      },
    });
    return () => {
      close();
      setIsLive(false);
    };
  }, [enabled]);

  return { isLive };
}
