import { Controller, Delete, HttpCode, Param, ParseUUIDPipe, Put, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ITEM_IMAGE_MAX_BYTES } from "@repo/shared/menu";
import { validationError } from "../../shared/validation/validation-error";
import type { AccessTokenPayload } from "../identity/access-token";
import { Roles } from "../identity/auth.decorators";
import { CurrentUser } from "../identity/current-user.decorator";
import { ItemImagesService } from "./item-images.service";

@Controller("menu/items/:id/image")
@Roles("OWNER", "MANAGER")
export class ItemImagesController {
  constructor(private readonly images: ItemImagesService) {}

  // PUT: an item has one image, and this replaces it. Multipart form, file field "image".
  // Guards run before interceptors, so a request without the right role is never read into
  // memory. A file over the limit is cut off and answered with 413.
  @Put()
  @UseInterceptors(FileInterceptor("image", { limits: { fileSize: ITEM_IMAGE_MAX_BYTES, files: 1 } }))
  replace(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    if (!file) throw validationError({ image: ["Fotoğraf seçin"] });
    return this.images.replace(user.restaurantId, id, file.buffer);
  }

  @Delete()
  @HttpCode(204)
  remove(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.images.remove(user.restaurantId, id);
  }
}
