import { ITEM_IMAGE_MAX_BYTES } from "@repo/shared/menu";
import { describe, expect, it } from "vitest";
import { checkPhotoFile } from "./photo-file";

describe("checkPhotoFile", () => {
  it("accepts a photo up to the limit", () => {
    expect(checkPhotoFile({ type: "image/jpeg", size: ITEM_IMAGE_MAX_BYTES })).toBeUndefined();
  });

  it("explains what to choose instead", () => {
    expect(checkPhotoFile({ type: "image/heic", size: 1 })).toMatch(/JPEG, PNG veya WebP/);
    expect(checkPhotoFile({ type: "image/jpeg", size: ITEM_IMAGE_MAX_BYTES + 1 })).toMatch(/en fazla 8 MB/);
  });
});
