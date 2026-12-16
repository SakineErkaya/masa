import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { publicMenuSchema, type CreateCategoryInput, type PublicMenu, type UpdateCategoryInput } from "@repo/shared/menu";
import { isNotFound } from "../../shared/prisma/errors";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { ImageStorage } from "../../shared/storage/image-storage";
import { RestaurantsService } from "../tenancy/restaurants.service";
import { menuItemFields, toMenuItem } from "./menu-item-view";
import { modifierGroupFields } from "./modifiers.service";

export const categoryFields = { id: true, name: true, position: true } as const;

// Stable order: position first, creation time breaks ties
const byPosition = [{ position: "asc" }, { createdAt: "asc" }] as const;

// Every query runs through forTenant(restaurantId): the code filters by restaurant
// and RLS enforces the same thing in the database.
@Injectable()
export class MenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ImageStorage,
    private readonly restaurants: RestaurantsService,
  ) {}

  // The whole active menu in one call: categories, their items, and each item's choice groups
  async getMenu(restaurantId: string) {
    const categories = await this.prisma.forTenant(restaurantId).category.findMany({
      where: { restaurantId, archivedAt: null },
      orderBy: [...byPosition],
      select: {
        ...categoryFields,
        items: {
          where: { archivedAt: null },
          orderBy: [...byPosition],
          select: {
            ...menuItemFields,
            // Archived groups are unlinked when archived, so every link here is live
            modifierGroups: { orderBy: { position: "asc" }, select: { group: { select: modifierGroupFields } } },
          },
        },
      },
    });
    // Flatten the join table away: clients see item.modifierGroups as plain groups
    return {
      categories: categories.map((category) => ({
        ...category,
        items: category.items.map(({ modifierGroups, ...item }) => ({
          ...toMenuItem(this.storage, item),
          modifierGroups: modifierGroups.map((link) => link.group),
        })),
      })),
    };
  }

  // The same menu for a guest who scanned the QR code; parse() keeps only the public fields
  async getPublicMenu(slug: string): Promise<PublicMenu> {
    const restaurant = await this.restaurants.findBySlug(slug);
    const { categories } = await this.getMenu(restaurant.id);
    return publicMenuSchema.parse({
      restaurant,
      categories: categories.filter((category) => category.items.length > 0),
    });
  }

  async createCategory(restaurantId: string, input: CreateCategoryInput) {
    const db = this.prisma.forTenant(restaurantId);
    // New categories go to the end unless a position is given
    const position =
      input.position ?? (await db.category.count({ where: { restaurantId, archivedAt: null } }));
    return db.category.create({ data: { restaurantId, name: input.name, position }, select: categoryFields });
  }

  async updateCategory(restaurantId: string, id: string, input: UpdateCategoryInput) {
    try {
      return await this.prisma.forTenant(restaurantId).category.update({
        where: { id, restaurantId, archivedAt: null },
        data: input,
        select: categoryFields,
      });
    } catch (error) {
      if (isNotFound(error)) throw new NotFoundException();
      throw error;
    }
  }

  // Archive, don't delete: orders will keep pointing at the items.
  // Refused while active items remain, so nothing disappears from the menu by accident.
  async archiveCategory(restaurantId: string, id: string) {
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const category = await tx.category.findFirst({ where: { id, restaurantId, archivedAt: null }, select: { id: true } });
      if (!category) throw new NotFoundException();
      const activeItems = await tx.menuItem.count({ where: { categoryId: id, archivedAt: null } });
      if (activeItems > 0) {
        throw new ConflictException(`Kategoride ${activeItems} ürün var; önce ürünleri taşıyın veya kaldırın.`);
      }
      await tx.category.update({ where: { id }, data: { archivedAt: new Date() } });
    });
  }
}
