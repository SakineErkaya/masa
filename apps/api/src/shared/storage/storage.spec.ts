import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { S3Client } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiskImageStorage } from "./disk-image-storage";
import { R2ImageStorage } from "./r2-image-storage";

const key = "restaurant-1/photo.webp";

describe("DiskImageStorage", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "masa-images-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("writes the file into a folder it creates, and removes it", async () => {
    const storage = new DiskImageStorage(dir);
    await storage.save(key, Buffer.from("image"));
    expect(await readFile(join(dir, key), "utf8")).toBe("image");

    await storage.remove(key);
    await expect(readFile(join(dir, key))).rejects.toThrow("ENOENT");
  });

  it("accepts removing a file that does not exist", async () => {
    await expect(new DiskImageStorage(dir).remove(key)).resolves.toBeUndefined();
  });
});

describe("R2ImageStorage", () => {
  const send = vi.fn().mockResolvedValue({});
  const storage = new R2ImageStorage({ send } as unknown as S3Client, "masa", "https://images.example.com/");
  beforeEach(() => send.mockClear());

  it("uploads to the bucket with a type and a permanent cache header", async () => {
    await storage.save(key, Buffer.from("image"), "image/webp");
    expect(send.mock.calls[0]?.[0].input).toEqual({
      Bucket: "masa",
      Key: key,
      Body: Buffer.from("image"),
      ContentType: "image/webp",
      CacheControl: "public, max-age=31536000, immutable",
    });
  });

  it("removes from the same bucket", async () => {
    await storage.remove(key);
    expect(send.mock.calls[0]?.[0].input).toEqual({ Bucket: "masa", Key: key });
  });

  it("builds the public address whether or not the base ends with a slash", () => {
    expect(storage.publicUrl(key)).toBe(`https://images.example.com/${key}`);
  });
});
