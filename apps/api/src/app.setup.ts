import { ConfigService } from "@nestjs/config";
import type { NestExpressApplication } from "@nestjs/platform-express";
import cookieParser from "cookie-parser";
import { RealtimeIoAdapter } from "./modules/realtime/realtime-io.adapter";
import type { Env } from "./shared/config/env";
import { RedisService } from "./shared/redis/redis.service";
import { DISK_IMAGE_DIR, DISK_IMAGE_PATH } from "./shared/storage/disk-image-storage";

// Shared by main.ts and e2e tests so tests run the same app as production
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  // Web proxies /api/* to this server, so both sides see the same paths (and cookie paths)
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.useWebSocketAdapter(new RealtimeIoAdapter(app, config.get("WEB_ORIGINS", { infer: true }), app.get(RedisService)));
  // In production browsers load images straight from R2, never through the API
  if (config.get("STORAGE_DRIVER", { infer: true }) === "disk") {
    app.useStaticAssets(DISK_IMAGE_DIR, { prefix: DISK_IMAGE_PATH, immutable: true, maxAge: "1y", index: false });
  }
  // Close DB/Redis connections cleanly on SIGTERM (e.g. Railway redeploys)
  app.enableShutdownHooks();
  return app;
}
