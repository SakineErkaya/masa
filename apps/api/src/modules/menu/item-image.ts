import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { ImageStorage } from "../../shared/storage/image-storage";

// Square sides in pixels: the QR menu's big plate at 2x, and small list previews at 2x
const SIDES = { full: 1120, thumbnail: 240 } as const;
export type ImageSize = keyof typeof SIDES;
export const IMAGE_SIZES = Object.keys(SIDES) as ImageSize[];

const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);
// A tiny file can claim huge dimensions and exhaust memory when decoded. 50 MP still
// covers the 48 MP photos of current phones.
const MAX_PIXELS = 50_000_000;

export class InvalidImageError extends Error {}

// One image is two files; the item stores the part of the name they share
export function imageFileKey(imageKey: string, size: ImageSize): string {
  return `${imageKey}-${size}.webp`;
}

// A new name each time: browsers may cache the files forever
export function newImageKey(restaurantId: string, itemId: string): string {
  return `${restaurantId}/${itemId}/${randomUUID()}`;
}

export async function saveImageFiles(storage: ImageStorage, imageKey: string, images: Record<ImageSize, Buffer>) {
  await Promise.all(IMAGE_SIZES.map((size) => storage.save(imageFileKey(imageKey, size), images[size], "image/webp")));
}

// Re-encoding is also the security check: only real pixels survive. Anything hidden in the
// file, and metadata such as the GPS position of the photo, is left behind.
export async function processItemImage(data: Buffer): Promise<Record<ImageSize, Buffer>> {
  try {
    const source = sharp(data, { limitInputPixels: MAX_PIXELS });
    // Read from the content, not from the file name or the Content-Type the client sent
    const { format } = await source.metadata();
    if (!ACCEPTED_FORMATS.has(format)) throw new InvalidImageError(`Unsupported format: ${format}`);

    const render = (size: ImageSize) =>
      source
        .clone()
        // Phones store rotation as metadata; apply it before that metadata is dropped
        .autoOrient()
        .resize(SIDES[size], SIDES[size], { fit: "cover" })
        .webp({ quality: 78 })
        .toBuffer();
    const [full, thumbnail] = await Promise.all([render("full"), render("thumbnail")]);
    return { full, thumbnail };
  } catch (error) {
    if (error instanceof InvalidImageError) throw error;
    throw new InvalidImageError("Image could not be read", { cause: error });
  }
}
