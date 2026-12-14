import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Close DB/Redis connections cleanly on SIGTERM (e.g. Railway redeploys)
  app.enableShutdownHooks();

  const port = app.get(ConfigService).get<number>("PORT", 4000);
  await app.listen(port);
}

void bootstrap();
