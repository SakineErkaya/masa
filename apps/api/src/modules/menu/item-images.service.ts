import { randomUUID } from "node:crypto";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { ImageStorage } from "../../shared/storage/image-storage";
import { validationError } from "../../shared/validation/validation-error";
import { IMAGE_SIZES, imageFileKey, InvalidImageError, processItemImage } from "./item-image";
import { menuItemFields, toMenuItem } from "./menu-item-view";

@Injectable()
export class ItemImagesService {
  private readonly logger = new Logger(ItemImagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ImageStorage,
  ) {}

  // Files and database can't commit together, so the order matters: new files first, then the
  // database, old files last. A failure at any point leaves at worst an unused file behind,
  // never an item pointing at a missing image.
  async replace(restaurantId: string, itemId: string, data: Buffer) {
    // Checked again by setImageKey; here it saves processing a photo for nothing
    await this.assertItem(restaurantId, itemId);
    const images = await processItemImage(data).catch((error: unknown) => {
      if (error instanceof InvalidImageError) {
        throw validationError({ image: ["Fotoğraf okunamadı. JPEG, PNG veya WebP bir dosya seçin."] });
      }
      throw error;
    });

    // A new name each time: browsers may cache the files forever
    const imageKey = `${restaurantId}/${itemId}/${randomUUID()}`;
    try {
      await Promise.all(
        IMAGE_SIZES.map((size) => this.storage.save(imageFileKey(imageKey, size), images[size], "image/webp")),
      );
      return await this.setImageKey(restaurantId, itemId, imageKey);
    } catch (error) {
      await this.removeFiles(imageKey);
      throw error;
    }
  }

  // Removing an image that isn't there succeeds, so a repeated request is harmless
  async remove(restaurantId: string, itemId: string) {
    await this.setImageKey(restaurantId, itemId, null);
  }

  private async assertItem(restaurantId: string, id: string) {
    const item = await this.prisma
      .forTenant(restaurantId)
      .menuItem.findFirst({ where: { id, restaurantId, archivedAt: null }, select: { id: true } });
    if (!item) throw new NotFoundException();
  }

  private async setImageKey(restaurantId: string, id: string, imageKey: string | null) {
    const { previousKey, item } = await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      // FOR UPDATE: of two uploads at once, the second waits and then sees (and cleans up)
      // the first one's files
      const [existing] = await tx.$queryRaw<{ imageKey: string | null }[]>`
        SELECT "imageKey" FROM "MenuItem"
        WHERE "id" = ${id}::uuid AND "restaurantId" = ${restaurantId}::uuid AND "archivedAt" IS NULL
        FOR UPDATE`;
      if (!existing) throw new NotFoundException();
      const item = await tx.menuItem.update({ where: { id }, data: { imageKey }, select: menuItemFields });
      return { previousKey: existing.imageKey, item };
    });
    if (previousKey) await this.removeFiles(previousKey);
    return toMenuItem(this.storage, item);
  }

  // Best effort: the menu is already correct, so a leftover file must not fail the request
  private async removeFiles(imageKey: string) {
    const results = await Promise.allSettled(
      IMAGE_SIZES.map((size) => this.storage.remove(imageFileKey(imageKey, size))),
    );
    if (results.some((r) => r.status === "rejected")) this.logger.warn(`Image files left behind: ${imageKey}`);
  }
}
