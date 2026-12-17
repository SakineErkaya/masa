import type { INestApplicationContext } from "@nestjs/common";
import { IoAdapter } from "@nestjs/platform-socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import type { Redis } from "ioredis";
import type { Server, ServerOptions } from "socket.io";

// Where the Socket.IO server is created, so its settings can come from the environment
export class RealtimeIoAdapter extends IoAdapter {
  private readonly connections: Redis[] = [];

  constructor(
    app: INestApplicationContext,
    private readonly origins: string[],
    private readonly redis: Redis,
  ) {
    super(app);
  }

  // Nest passes only what the gateway decorator sets; socket.io fills in the rest with its
  // defaults, though its type declares every option as required
  override createIOServer(port: number | undefined, options?: Partial<ServerOptions>): Server {
    const server = super.createIOServer(port, {
      ...options,
      // The browser connects from the web app's address, straight to the API
      cors: { origin: this.origins },
      // WebSocket only. Long-polling would need every request of a client to reach the same
      // server (sticky sessions); when the socket fails, screens poll the API instead.
      transports: ["websocket"],
      // The web app bundles socket.io-client itself
      serveClient: false,
    } as ServerOptions) as Server;
    // With several API servers, an event emitted on one reaches screens connected to the others.
    // Two extra connections: one that listens to channels can't publish.
    const publisher = this.newConnection(this.redis);
    const subscriber = this.newConnection(this.redis);
    server.adapter(createAdapter(publisher, subscriber));
    return server;
  }

  override async close(server: Server): Promise<void> {
    await super.close(server);
    await Promise.all(this.connections.splice(0).map((connection) => connection.quit()));
  }

  private newConnection(redis: Redis): Redis {
    const connection = redis.duplicate();
    // Same reason as in RedisService: reconnecting is automatic, the errors only need a home
    connection.on("error", () => undefined);
    this.connections.push(connection);
    return connection;
  }
}
