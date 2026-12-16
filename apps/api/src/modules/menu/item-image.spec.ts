import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { InvalidImageError, processItemImage } from "./item-image";

// Left half red, right half blue
const twoColors = () =>
  sharp({ create: { width: 400, height: 200, channels: 3, background: "red" } }).composite([
    { input: { create: { width: 200, height: 200, channels: 3, background: "blue" } }, left: 200, top: 0 },
  ]);

describe("processItemImage", () => {
  it("turns a photo into two square WebP files", async () => {
    const { full, thumbnail } = await processItemImage(await twoColors().jpeg().toBuffer());
    expect(await sharp(full).metadata()).toMatchObject({ format: "webp", width: 1120, height: 1120 });
    expect(await sharp(thumbnail).metadata()).toMatchObject({ format: "webp", width: 240, height: 240 });
  });

  it("applies the phone's rotation and drops the metadata, GPS included", async () => {
    const photo = await twoColors()
      .jpeg()
      // Orientation 6: the camera was turned, rotate 90 degrees clockwise to display
      .withExif({ IFD0: { Make: "Phone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "41/1 0/1 0/1" } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();

    const { thumbnail } = await processItemImage(photo);
    const result = await sharp(thumbnail).metadata();
    expect(result.exif).toBeUndefined();
    expect(result.orientation).toBeUndefined();
    // Left half (red) is now on top
    const { data, info } = await sharp(thumbnail).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const top = data.subarray((20 * info.width + 120) * info.channels);
    expect(top[0]).toBeGreaterThan(200);
    expect(top[2]).toBeLessThan(60);
  });

  it("rejects files that only pretend to be images, and formats we don't accept", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await expect(processItemImage(Buffer.from("<script>alert(1)</script>"))).rejects.toThrow(InvalidImageError);
    await expect(processItemImage(svg)).rejects.toThrow(InvalidImageError);
    await expect(processItemImage(await twoColors().gif().toBuffer())).rejects.toThrow(InvalidImageError);
  });

  it("rejects a small file that unpacks to an enormous picture", async () => {
    const bomb = await sharp({ create: { width: 8000, height: 8000, channels: 3, background: "white" } })
      .png()
      .toBuffer();
    expect(bomb.length).toBeLessThan(1_000_000);
    await expect(processItemImage(bomb)).rejects.toThrow(InvalidImageError);
  });
});
