import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { slugify, withRandomSuffix } from "./domain/slugify";

const publicFields = { id: true, name: true, slug: true, timezone: true, currency: true } as const;

@Injectable()
export class RestaurantsService {
  constructor(private readonly prisma: PrismaService) {}

  // Runs inside the caller's transaction (tx), so user + restaurant + membership commit together.
  // tx must come from SystemPrismaService: the slug check has to see every restaurant.
  // forceSuffix is set by the caller's retry after a slug race lost on the unique constraint.
  async createWithOwner(
    tx: Prisma.TransactionClient,
    input: { name: string; ownerId: string; forceSuffix?: boolean },
  ) {
    const base = slugify(input.name);
    const taken = await tx.restaurant.findUnique({ where: { slug: base }, select: { id: true } });
    const slug = input.forceSuffix || taken ? withRandomSuffix(base) : base;

    const restaurant = await tx.restaurant.create({ data: { name: input.name, slug }, select: publicFields });
    await tx.membership.create({ data: { restaurantId: restaurant.id, userId: input.ownerId, role: "OWNER" } });
    return restaurant;
  }

  // Always scoped by the restaurantId from the access token
  async findCurrent(restaurantId: string) {
    const restaurant = await this.prisma.forTenant(restaurantId).restaurant.findUnique({ where: { id: restaurantId }, select: publicFields });
    if (!restaurant) throw new NotFoundException();
    return restaurant;
  }

  rename(restaurantId: string, name: string) {
    return this.prisma.forTenant(restaurantId).restaurant.update({ where: { id: restaurantId }, data: { name }, select: publicFields });
  }
}
