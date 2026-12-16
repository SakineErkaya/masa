import { Module } from "@nestjs/common";
import { StorageModule } from "../../shared/storage/storage.module";
import { TenancyModule } from "../tenancy/tenancy.module";
import { ItemImagesController } from "./item-images.controller";
import { ItemImagesService } from "./item-images.service";
import { MenuItemsService } from "./menu-items.service";
import { MenuController } from "./menu.controller";
import { MenuService } from "./menu.service";
import { ModifiersController } from "./modifiers.controller";
import { ModifiersService } from "./modifiers.service";
import { PublicMenuController } from "./public-menu.controller";

// CRUD module (controller -> service -> Prisma). Exports MenuService for the ordering
// module later, which must not read menu tables directly.
@Module({
  imports: [StorageModule, TenancyModule],
  controllers: [MenuController, ItemImagesController, ModifiersController, PublicMenuController],
  providers: [MenuService, MenuItemsService, ItemImagesService, ModifiersService],
  exports: [MenuService],
})
export class MenuModule {}
