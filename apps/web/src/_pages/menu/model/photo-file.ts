import { ITEM_IMAGE_MAX_BYTES, ITEM_IMAGE_TYPES } from "@repo/shared/menu";

export const photoAccept = ITEM_IMAGE_TYPES.join(",");
export const photoTooLarge = `Fotoğraf en fazla ${ITEM_IMAGE_MAX_BYTES / 1024 / 1024} MB olabilir. Daha küçük bir dosya seçin.`;

// Catches the obvious mistakes before a long upload; the API checks the real content.
// Returns the message to show, or undefined when the file can be sent.
export function checkPhotoFile(file: { type: string; size: number }): string | undefined {
  if (!ITEM_IMAGE_TYPES.some((type) => type === file.type)) return "JPEG, PNG veya WebP bir dosya seçin.";
  if (file.size > ITEM_IMAGE_MAX_BYTES) return photoTooLarge;
}
