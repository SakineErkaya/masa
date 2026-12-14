import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { Public } from "../identity/auth.decorators";

// Probed by Railway / load balancers without credentials
@Public()
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      // 503 tells Railway / load balancers to stop routing traffic here
      throw new ServiceUnavailableException({ status: "error", db: "down" });
    }
    return { status: "ok", db: "up" };
  }
}
