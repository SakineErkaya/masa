import { Injectable, NotFoundException } from "@nestjs/common";
import type { CreateMenuItemInput, UpdateMenuItemInput } from "@repo/shared/menu";
import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { ImageStorage } from "../../shared/storage/image-storage";
import { validationError } from "../../shared/validation/validation-error";
import { menuItemFields, toMenuItem } from "./menu-item-view";

type Tx = Prisma.TransactionClient;

// Same body shape as ZodValidationPipe errors, so the form can show it under the field
const unknownCategory = () => validationError({ categoryId: ["Kategori bulunamadı"] });

async function assertActiveCategory(tx: Tx, restaurantId: string, categoryId: string) {
  const found = await tx.category.findFirst({ where: { id: categoryId, restaurantId, archivedAt: null }, select: { id: true } });
  if (!found) throw unknownCategory();
}

// Closes the current price range and opens a new one. The new range always starts after the
// old one (even within the same millisecond or with a slightly behind clock), so ranges
// never overlap or run backwards; the database also checks validTo > validFrom.
async function changePrice(tx: Tx, restaurantId: string, menuItemId: string, priceKurus: number | null) {
  const current = await tx.priceHistory.findFirst({ where: { menuItemId, validTo: null } });
  const now = new Date(Math.max(Date.now(), (current?.validFrom.getTime() ?? 0) + 1));
  if (current) await tx.priceHistory.update({ where: { id: current.id }, data: { validTo: now } });
  // null: the item left the menu, so no price is current any more
  if (priceKurus !== null) {
    await tx.priceHistory.create({ data: { restaurantId, menuItemId, priceKurus, validFrom: now } });
  }
}

@Injectable()
export class MenuItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ImageStorage,
  ) {}

  // Item + its first price range commit together
  create(restaurantId: string, input: CreateMenuItemInput) {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      await assertActiveCategory(tx, restaurantId, input.categoryId);
      const position =
        input.position ?? (await tx.menuItem.count({ where: { categoryId: input.categoryId, archivedAt: null } }));
      const item = await tx.menuItem.create({ data: { ...input, restaurantId, position }, select: menuItemFields });
      await changePrice(tx, restaurantId, item.id, item.priceKurus);
      return toMenuItem(this.storage, item);
    });
  }

  update(restaurantId: string, id: string, input: UpdateMenuItemInput) {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const existing = await tx.menuItem.findFirst({
        where: { id, restaurantId, archivedAt: null },
        select: { priceKurus: true },
      });
      if (!existing) throw new NotFoundException();
      if (input.categoryId) await assertActiveCategory(tx, restaurantId, input.categoryId);

      const item = await tx.menuItem.update({ where: { id }, data: input, select: menuItemFields });
      // Only a real change opens a new range ("save" without edits leaves history alone)
      if (input.priceKurus !== undefined && input.priceKurus !== existing.priceKurus) {
        await changePrice(tx, restaurantId, id, input.priceKurus);
      }
      return toMenuItem(this.storage, item);
    });
  }

  // Sold out or back, nothing else: what the kitchen may change. One query, so no transaction.
  async setAvailability(restaurantId: string, id: string, isAvailable: boolean) {
    const { count } = await this.prisma
      .forTenant(restaurantId)
      .menuItem.updateMany({ where: { id, restaurantId, archivedAt: null }, data: { isAvailable } });
    if (count === 0) throw new NotFoundException();
  }

  // Archived items leave the menu but stay in the database for past orders and reports
  async archive(restaurantId: string, id: string) {
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const { count } = await tx.menuItem.updateMany({
        where: { id, restaurantId, archivedAt: null },
        data: { archivedAt: new Date() },
      });
      if (count === 0) throw new NotFoundException();
      await changePrice(tx, restaurantId, id, null);
    });
  }
}
