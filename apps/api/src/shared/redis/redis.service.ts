import { Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";
import type { Env } from "../config/env";

// One connection for commands (tickets, later rate limits). Socket.IO's adapter opens its own
// two from this one, because a connection that listens to channels can do nothing else.
@Injectable()
export class RedisService extends Redis implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);

  constructor(config: ConfigService<Env, true>) {
    super(config.get("REDIS_URL", { infer: true }), {
      // While Redis is down a command fails after one retry instead of waiting for it to return:
      // a live connection is then refused and the screen falls back to polling
      maxRetriesPerRequest: 1,
    });
    // ioredis reconnects by itself; without a listener every failed attempt is an unhandled error
    this.on("error", (error: Error) => this.logger.warn(`Redis: ${error.message}`));
  }

  async onModuleDestroy(): Promise<void> {
    await this.quit();
  }
}
