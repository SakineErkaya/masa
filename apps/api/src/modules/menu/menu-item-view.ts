import type { ImageStorage } from "../../shared/storage/image-storage";
import { imageFileKey } from "./item-image";

export const menuItemFields = {
  id: true,
  categoryId: true,
  name: true,
  description: true,
  priceKurus: true,
  vatRate: true,
  station: true,
  allergens: true,
  isAvailable: true,
  position: true,
  imageKey: true,
} as const;

// Database row -> API response: clients get ready-to-use addresses, never the storage key
export function toMenuItem<T extends { imageKey: string | null }>(storage: ImageStorage, row: T) {
  const { imageKey, ...item } = row;
  return {
    ...item,
    image: imageKey && {
      url: storage.publicUrl(imageFileKey(imageKey, "full")),
      thumbnailUrl: storage.publicUrl(imageFileKey(imageKey, "thumbnail")),
    },
  };
}
