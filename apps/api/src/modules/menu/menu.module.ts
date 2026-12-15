import { Module } from "@nestjs/common";
import { MenuItemsService } from "./menu-items.service";
import { MenuController } from "./menu.controller";
import { MenuService } from "./menu.service";

// CRUD module (controller -> service -> Prisma). Exports MenuService for the ordering
// module later, which must not read menu tables directly.
@Module({
  controllers: [MenuController],
  providers: [MenuService, MenuItemsService],
  exports: [MenuService],
})
export class MenuModule {}
