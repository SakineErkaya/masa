import type { RealtimeTicket } from "@repo/shared/realtime";
import { io, type Socket } from "socket.io-client";
import { retryDelayMs } from "./sequence";

export type LiveHandlers = {
  onLive: (isLive: boolean) => void;
  onConnect: () => void;
  onMessage: (name: string, data: unknown) => void;
};

// Without REALTIME_URL on the server: the API on this page's own host. Works on localhost and
// from a phone on the same network (http://192.168.x.x:3000 -> :4000).
const sameHost = () => `${window.location.protocol}//${window.location.hostname}:4000`;

/**
 * Keeps a Socket.IO connection open until close() is called.
 *
 * Every attempt asks for a new ticket: tickets work once and only for 30 seconds. Socket.IO
 * reconnects by itself after a network drop, but not when the server refuses the ticket or ends
 * the connection (its time is up), so those come back here, a little later each time.
 */
export function openLive(getTicket: () => Promise<RealtimeTicket>, handlers: LiveHandlers): () => void {
  let closed = false;
  let socket: Socket | undefined;
  let attempt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The first ticket also says where to connect; it is used for the first attempt
  let firstTicket: string | undefined;

  const later = (action: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(() => !closed && action(), retryDelayMs(attempt++));
  };

  const ticket = async (): Promise<string> => {
    const ready = firstTicket;
    firstTicket = undefined;
    return ready ?? (await getTicket()).ticket;
  };

  async function start() {
    let url: string;
    try {
      const first = await getTicket();
      firstTicket = first.ticket;
      url = first.url ?? sameHost();
    } catch {
      return later(() => void start());
    }
    if (closed) return;

    const live = io(url, {
      transports: ["websocket"],
      // Called before every attempt. An empty answer is refused by the server, which brings
      // the retry below into play.
      auth: (send) => {
        ticket().then(
          (value) => send({ ticket: value }),
          () => send({}),
        );
      },
    });
    socket = live;
    live.on("connect", () => {
      attempt = 0;
      handlers.onLive(true);
      handlers.onConnect();
    });
    live.on("disconnect", (reason) => {
      handlers.onLive(false);
      // The server ended it (its time was up): Socket.IO leaves that to us
      if (reason === "io server disconnect") later(() => live.connect());
    });
    live.on("connect_error", () => {
      handlers.onLive(false);
      // inactive: the server refused the ticket, so Socket.IO won't try again by itself
      if (!live.active) later(() => live.connect());
    });
    live.onAny((name: string, data: unknown) => handlers.onMessage(name, data));
  }

  void start();
  return () => {
    closed = true;
    clearTimeout(timer);
    socket?.close();
  };
}
