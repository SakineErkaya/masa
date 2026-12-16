import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env";
import { ConnectedPrismaClient } from "./connected-prisma-client";

/**
 * Connects as masa_system, which bypasses row-level security. Only for flows that must look
 * across restaurants before one is known: sign-up, login, token refresh, and finding a guest's
 * restaurant by its slug. Everything after that goes through PrismaService.forTenant() instead.
 */
@Injectable()
export class SystemPrismaService extends ConnectedPrismaClient {
  constructor(config: ConfigService<Env, true>) {
    super(config.get("SYSTEM_DATABASE_URL", { infer: true }));
  }
}
