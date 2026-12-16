import { ImageStorage } from "../src/shared/storage/image-storage";

// Keeps files in memory so e2e tests never touch the disk or R2, and can check what is stored
export class MemoryImageStorage extends ImageStorage {
  readonly files = new Map<string, Buffer>();

  async save(key: string, data: Buffer): Promise<void> {
    this.files.set(key, data);
  }

  async remove(key: string): Promise<void> {
    this.files.delete(key);
  }

  publicUrl(key: string): string {
    return `https://images.test/${key}`;
  }
}
