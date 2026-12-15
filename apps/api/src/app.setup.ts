import type { INestApplication } from "@nestjs/common";
import cookieParser from "cookie-parser";

// Shared by main.ts and e2e tests so tests run the same app as production
export function configureApp(app: INestApplication): INestApplication {
  // Web proxies /api/* to this server, so both sides see the same paths (and cookie paths)
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  // Close DB/Redis connections cleanly on SIGTERM (e.g. Railway redeploys)
  app.enableShutdownHooks();
  return app;
}
