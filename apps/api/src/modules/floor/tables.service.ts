import { Injectable, NotFoundException } from "@nestjs/common";
import { publicTableSchema, type PublicTable } from "@repo/shared/floor";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { RestaurantsService } from "../tenancy/restaurants.service";
import { isTableCode } from "./domain/table-code";

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly restaurants: RestaurantsService,
  ) {}

  // The table behind a scanned QR. An unknown, replaced or archived code is a plain 404:
  // the answer never says which one it was.
  async findByCode(restaurantId: string, code: string) {
    const table = isTableCode(code)
      ? await this.prisma.forTenant(restaurantId).table.findFirst({
          where: { restaurantId, code, archivedAt: null },
          select: { id: true, name: true },
        })
      : null;
    if (!table) throw new NotFoundException();
    return table;
  }

  // From the two parts of a QR address to the restaurant and the table
  async locate(slug: string, code: string) {
    const { id: restaurantId } = await this.restaurants.findBySlug(slug);
    return { restaurantId, table: await this.findByCode(restaurantId, code) };
  }

  async getPublicTable(slug: string, code: string): Promise<PublicTable> {
    return publicTableSchema.parse((await this.locate(slug, code)).table);
  }
}
