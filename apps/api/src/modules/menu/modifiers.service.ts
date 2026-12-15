import { Injectable, NotFoundException } from "@nestjs/common";
import type {
  CreateModifierGroupInput,
  CreateModifierInput,
  UpdateModifierGroupInput,
  UpdateModifierInput,
} from "@repo/shared/menu";
import type { Prisma } from "../../generated/prisma/client";
import { isNotFound } from "../../shared/prisma/errors";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { validationError } from "../../shared/validation/validation-error";

const byPosition = [{ position: "asc" }, { createdAt: "asc" }] as const;

export const modifierFields = {
  id: true,
  name: true,
  priceDeltaKurus: true,
  isAvailable: true,
  position: true,
} satisfies Prisma.ModifierSelect;
// A group as clients see it: with its active choices, in order
export const modifierGroupFields = {
  id: true,
  name: true,
  minSelect: true,
  maxSelect: true,
  position: true,
  modifiers: { where: { archivedAt: null }, orderBy: [...byPosition], select: modifierFields },
} satisfies Prisma.ModifierGroupSelect;

// The library of reusable choice groups, and which items offer them
@Injectable()
export class ModifiersService {
  constructor(private readonly prisma: PrismaService) {}

  listGroups(restaurantId: string) {
    return this.prisma.forTenant(restaurantId).modifierGroup.findMany({
      where: { restaurantId, archivedAt: null },
      orderBy: [...byPosition],
      select: modifierGroupFields,
    });
  }

  async createGroup(restaurantId: string, input: CreateModifierGroupInput) {
    const db = this.prisma.forTenant(restaurantId);
    const position = input.position ?? (await db.modifierGroup.count({ where: { restaurantId, archivedAt: null } }));
    return db.modifierGroup.create({
      data: { restaurantId, name: input.name, minSelect: input.minSelect, maxSelect: input.maxSelect, position },
      select: modifierGroupFields,
    });
  }

  // A PATCH may send only one end of the range, so the rule is checked against the stored row
  async updateGroup(restaurantId: string, id: string, input: UpdateModifierGroupInput) {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const group = await tx.modifierGroup.findFirst({
        where: { id, restaurantId, archivedAt: null },
        select: { minSelect: true, maxSelect: true },
      });
      if (!group) throw new NotFoundException();
      const minSelect = input.minSelect ?? group.minSelect;
      const maxSelect = input.maxSelect ?? group.maxSelect;
      if (maxSelect < minSelect) {
        throw validationError({ maxSelect: ["En fazla seçim, en az seçimden küçük olamaz"] });
      }
      return tx.modifierGroup.update({ where: { id }, data: input, select: modifierGroupFields });
    });
  }

  // Archived, not deleted (orders will name their choices). Items stop offering it right away.
  async archiveGroup(restaurantId: string, id: string) {
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const { count } = await tx.modifierGroup.updateMany({
        where: { id, restaurantId, archivedAt: null },
        data: { archivedAt: new Date() },
      });
      if (count === 0) throw new NotFoundException();
      await tx.menuItemModifierGroup.deleteMany({ where: { groupId: id } });
    });
  }

  async createModifier(restaurantId: string, groupId: string, input: CreateModifierInput) {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const group = await tx.modifierGroup.findFirst({
        where: { id: groupId, restaurantId, archivedAt: null },
        select: { id: true },
      });
      if (!group) throw new NotFoundException();
      const position = input.position ?? (await tx.modifier.count({ where: { groupId, archivedAt: null } }));
      return tx.modifier.create({
        data: {
          restaurantId,
          groupId,
          name: input.name,
          priceDeltaKurus: input.priceDeltaKurus,
          isAvailable: input.isAvailable,
          position,
        },
        select: modifierFields,
      });
    });
  }

  async updateModifier(restaurantId: string, id: string, input: UpdateModifierInput) {
    try {
      return await this.prisma.forTenant(restaurantId).modifier.update({
        where: { id, restaurantId, archivedAt: null },
        data: input,
        select: modifierFields,
      });
    } catch (error) {
      if (isNotFound(error)) throw new NotFoundException();
      throw error;
    }
  }

  async archiveModifier(restaurantId: string, id: string) {
    const { count } = await this.prisma.forTenant(restaurantId).modifier.updateMany({
      where: { id, restaurantId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException();
  }

  // Replaces the item's groups; the array order becomes the display order
  async setItemGroups(restaurantId: string, menuItemId: string, groupIds: string[]) {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const item = await tx.menuItem.findFirst({
        where: { id: menuItemId, restaurantId, archivedAt: null },
        select: { id: true },
      });
      if (!item) throw new NotFoundException();
      // Every id must be an active group of this restaurant (RLS already hides other restaurants')
      const found = await tx.modifierGroup.count({ where: { id: { in: groupIds }, restaurantId, archivedAt: null } });
      if (found !== groupIds.length) throw validationError({ groupIds: ["Seçenek grubu bulunamadı"] });

      await tx.menuItemModifierGroup.deleteMany({ where: { menuItemId } });
      await tx.menuItemModifierGroup.createMany({
        data: groupIds.map((groupId, position) => ({ restaurantId, menuItemId, groupId, position })),
      });
      const links = await tx.menuItemModifierGroup.findMany({
        where: { menuItemId },
        orderBy: { position: "asc" },
        select: { group: { select: modifierGroupFields } },
      });
      return links.map((link) => link.group);
    });
  }
}
