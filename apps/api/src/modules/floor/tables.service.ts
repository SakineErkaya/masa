import { Injectable, NotFoundException } from "@nestjs/common";
import { publicTableSchema, type PublicTable, type Tables } from "@repo/shared/floor";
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

  async findActive(restaurantId: string, id: string) {
    const table = await this.prisma.forTenant(restaurantId).table.findFirst({
      where: { id, restaurantId, archivedAt: null },
      select: { id: true, name: true },
    });
    if (!table) throw new NotFoundException();
    return table;
  }

  async list(restaurantId: string): Promise<Tables> {
    const tables = await this.prisma.forTenant(restaurantId).table.findMany({
      where: { restaurantId, archivedAt: null },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true },
    });
    return { tables };
  }

  // Archived tables too: an order keeps its table's name
  async namesById(restaurantId: string, ids: readonly string[]): Promise<Map<string, string>> {
    const tables = await this.prisma.forTenant(restaurantId).table.findMany({
      where: { restaurantId, id: { in: [...ids] } },
      select: { id: true, name: true },
    });
    return new Map(tables.map(({ id, name }) => [id, name]));
  }
}
