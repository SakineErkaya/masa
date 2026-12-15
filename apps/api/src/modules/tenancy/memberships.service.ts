import { Injectable } from "@nestjs/common";
import { SystemPrismaService } from "../../shared/prisma/system-prisma.service";

const withRestaurant = { restaurant: { select: { id: true, name: true } } } as const;

// Read access to memberships for other modules (identity uses it at login/refresh)
@Injectable()
export class MembershipsService {
  // findForLogin runs before a restaurant is chosen, so it can't be tenant-scoped
  constructor(private readonly prisma: SystemPrismaService) {}

  // A given restaurant, or the user's oldest membership (deterministic default)
  findForLogin(userId: string, restaurantId?: string) {
    return this.prisma.membership.findFirst({
      where: { userId, ...(restaurantId ? { restaurantId } : {}) },
      orderBy: { createdAt: "asc" },
      include: withRestaurant,
    });
  }
}
