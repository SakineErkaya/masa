import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { ImageStorage } from "./image-storage";

// Relative to apps/api, where every script runs (git-ignored)
export const DISK_IMAGE_DIR = "uploads";
// Under /api so the web app's existing rewrite forwards it; served in app.setup.ts
export const DISK_IMAGE_PATH = "/api/media";

// Local development only: works offline and without a Cloudflare account
export class DiskImageStorage extends ImageStorage {
  constructor(private readonly dir: string) {
    super();
  }

  async save(key: string, data: Buffer): Promise<void> {
    const path = join(this.dir, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }

  async remove(key: string): Promise<void> {
    await rm(join(this.dir, key), { force: true });
  }

  publicUrl(key: string): string {
    return `${DISK_IMAGE_PATH}/${key}`;
  }
}
