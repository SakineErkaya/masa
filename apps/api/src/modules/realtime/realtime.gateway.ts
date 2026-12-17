import { Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayInit,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
import { EventBus } from "../../shared/events/event-bus";
import { EventFeedService, toWire } from "./event-feed.service";
import { TicketService, type Ticket } from "./ticket.service";

export const HEARTBEAT_MS = 30_000;

const STAFF_ROOM = "restaurant:";
const staffRoom = (restaurantId: string) => `${STAFF_ROOM}${restaurantId}`;
const tableRoom = (tableId: string) => `table:${tableId}`;

type SocketData = { ticket: Ticket };

// Live updates over Socket.IO. Messages to screens:
//   "hello" { seq }  right after connecting (staff): where the log stands
//   "event" event    something changed (staff: whole restaurant; guests: their table)
//   "seq" { seq }    every 30 s (staff): lets a screen notice an event that never arrived
// CORS and the transport are set where the server is created (app.setup.ts).
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name);
  @WebSocketServer() private readonly server!: Server;
  private stopListening?: () => void;
  private heartbeat?: NodeJS.Timeout;

  constructor(
    private readonly tickets: TicketService,
    private readonly feed: EventFeedService,
    private readonly bus: EventBus,
  ) {}

  // Before a connection exists: without a valid ticket the client gets connect_error and never
  // joins anything. The message tells it to ask for a new ticket.
  afterInit(server: Server): void {
    server.use((socket, next) => {
      void this.tickets.verify(socket.handshake.auth["ticket"]).then((ticket) => {
        if (!ticket) return next(new Error("ticket"));
        (socket.data as SocketData).ticket = ticket;
        next();
      });
    });
  }

  onModuleInit(): void {
    this.stopListening = this.bus.subscribe((events) => {
      for (const event of events) {
        const wire = toWire(event);
        // One emit, both rooms: a socket in both would get it once
        const rooms = [staffRoom(event.restaurantId)];
        if (event.tableId) rooms.push(tableRoom(event.tableId));
        this.server.to(rooms).emit("event", wire);
      }
    });
    this.heartbeat = setInterval(() => void this.beat(), HEARTBEAT_MS);
  }

  onModuleDestroy(): void {
    this.stopListening?.();
    clearInterval(this.heartbeat);
  }

  // Runs only for sockets the ticket check let through
  async handleConnection(socket: Socket): Promise<void> {
    const { ticket } = socket.data as SocketData;
    // The connection ends with the right behind it; the screen comes back with a new ticket
    const ending = setTimeout(() => socket.disconnect(true), ticket.until * 1000 - Date.now());
    socket.on("disconnect", () => clearTimeout(ending));

    if (ticket.type === "guest") {
      await socket.join(tableRoom(ticket.tableId));
      return;
    }
    try {
      // Read before joining: an event in between arrives with a higher number than "hello" says
      // plus one, so the screen fetches it. Joined first, it could arrive before "hello".
      const seq = await this.feed.currentSeq(ticket.restaurantId);
      await socket.join(staffRoom(ticket.restaurantId));
      socket.emit("hello", { seq });
    } catch (error) {
      this.logger.error("Could not admit a connection", error);
      socket.disconnect(true);
    }
  }

  // Only for restaurants with a screen connected to this server
  private async beat(): Promise<void> {
    for (const room of this.server.sockets.adapter.rooms.keys()) {
      if (!room.startsWith(STAFF_ROOM)) continue;
      try {
        const seq = await this.feed.currentSeq(room.slice(STAFF_ROOM.length));
        this.server.to(room).emit("seq", { seq });
      } catch (error) {
        this.logger.error("Heartbeat failed", error);
      }
    }
  }
}
