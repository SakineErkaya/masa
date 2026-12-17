import { Injectable, Logger } from "@nestjs/common";
import type { StoredEvent } from "./append-events";

type Listener = (events: StoredEvent[]) => void;

// In-process hand-over of committed events. The module that changed something doesn't know who
// listens (the socket gateway, later maybe reports); it only knows the change is stored.
@Injectable()
export class EventBus {
  private readonly logger = new Logger(EventBus.name);
  private readonly listeners = new Set<Listener>();

  // Returns the way to stop listening
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // Runs after the commit: a failing listener must not turn a stored change into an error
  // for the user. Screens notice a lost event by its number and ask for it again.
  publish(events: StoredEvent[]): void {
    if (events.length === 0) return;
    for (const listener of this.listeners) {
      try {
        listener(events);
      } catch (error) {
        this.logger.error("An event listener failed", error);
      }
    }
  }
}
