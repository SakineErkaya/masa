import { S3Client } from "@aws-sdk/client-s3";
import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env";
import { DISK_IMAGE_DIR, DiskImageStorage } from "./disk-image-storage";
import { ImageStorage } from "./image-storage";
import { R2ImageStorage } from "./r2-image-storage";

// Exported for the demo seed, which runs outside Nest
export function createImageStorage(config: ConfigService<Env, true>): ImageStorage {
  if (config.get("STORAGE_DRIVER", { infer: true }) === "disk") return new DiskImageStorage(DISK_IMAGE_DIR);

  // validateEnv has already checked that these are set when the driver is r2
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${config.getOrThrow("R2_ACCOUNT_ID", { infer: true })}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.getOrThrow("R2_ACCESS_KEY_ID", { infer: true }),
      secretAccessKey: config.getOrThrow("R2_SECRET_ACCESS_KEY", { infer: true }),
    },
  });
  return new R2ImageStorage(
    client,
    config.getOrThrow("R2_BUCKET", { infer: true }),
    config.getOrThrow("R2_PUBLIC_URL", { infer: true }),
  );
}

// Not global: only modules that handle images import it
@Module({
  providers: [{ provide: ImageStorage, inject: [ConfigService], useFactory: createImageStorage }],
  exports: [ImageStorage],
})
export class StorageModule {}
