import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env";
import type { Prisma } from "../../generated/prisma/client";
import { ConnectedPrismaClient } from "./connected-prisma-client";

// Makes the restaurant visible to the RLS policies for the rest of the current transaction only
// (is_local = true), so a pooled connection never carries it into someone else's query.
function setTenant(client: Prisma.TransactionClient | PrismaService, restaurantId: string) {
  return client.$executeRaw`SELECT set_config('app.restaurant_id', ${restaurantId}, true)`;
}

/**
 * Connects as masa_app, which is subject to row-level security. Tables with a restaurantId
 * only return (and accept) rows of the restaurant set for the transaction; with none set
 * they behave as empty. Use forTenant() or tenantTransaction() for those tables.
 */
@Injectable()
export class PrismaService extends ConnectedPrismaClient {
  constructor(config: ConfigService<Env, true>) {
    super(config.get("APP_DATABASE_URL", { infer: true }));
  }

  // Every model query runs as [set restaurant, query] in one short transaction.
  // Usage: this.prisma.forTenant(user.restaurantId).restaurant.findUnique(...)
  // Raw SQL ($queryRaw) is not covered: run it inside tenantTransaction() instead.
  forTenant(restaurantId: string) {
    return this.$extends({
      query: {
        $allModels: {
          $allOperations: async ({ args, query }) => {
            const [, result] = await this.$transaction([setTenant(this, restaurantId), query(args)]);
            return result;
          },
        },
      },
    });
  }

  // Several queries that must commit together (e.g. an order and its outbox event)
  async tenantTransaction<T>(restaurantId: string, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return this.$transaction(async (tx) => {
      await setTenant(tx, restaurantId);
      return fn(tx);
    });
  }
}
