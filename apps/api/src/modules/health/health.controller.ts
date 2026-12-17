import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { SystemPrismaService } from "../../shared/prisma/system-prisma.service";
import { RedisService } from "../../shared/redis/redis.service";
import { Public } from "../identity/auth.decorators";

// Probed by Railway / load balancers without credentials
@Public()
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly systemPrisma: SystemPrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  async check() {
    try {
      // Both roles: a wrong password on either one breaks part of the app
      await Promise.all([this.prisma.$queryRaw`SELECT 1`, this.systemPrisma.$queryRaw`SELECT 1`]);
    } catch {
      // 503 tells Railway / load balancers to stop routing traffic here
      throw new ServiceUnavailableException({ status: "error", db: "down" });
    }
    // Without Redis only live updates stop (screens poll instead): reported, but still 200, so
    // Railway keeps sending orders here
    const redisUp = await this.redis.ping().then(
      () => true,
      () => false,
    );
    return redisUp ? { status: "ok", db: "up", redis: "up" } : { status: "degraded", db: "up", redis: "down" };
  }
}
