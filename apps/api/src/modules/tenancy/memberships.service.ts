import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../shared/prisma/prisma.service";

const withRestaurant = { restaurant: { select: { id: true, name: true } } } as const;

// Read access to memberships for other modules (identity uses it at login/refresh)
@Injectable()
export class MembershipsService {
  constructor(private readonly prisma: PrismaService) {}

  // A given restaurant, or the user's oldest membership (deterministic default)
  findForLogin(userId: string, restaurantId?: string) {
    return this.prisma.membership.findFirst({
      where: { userId, ...(restaurantId ? { restaurantId } : {}) },
      orderBy: { createdAt: "asc" },
      include: withRestaurant,
    });
  }
}
