import { Module } from "@nestjs/common";
import { MenuItemsService } from "./menu-items.service";
import { MenuController } from "./menu.controller";
import { MenuService } from "./menu.service";
import { ModifiersController } from "./modifiers.controller";
import { ModifiersService } from "./modifiers.service";

// CRUD module (controller -> service -> Prisma). Exports MenuService for the ordering
// module later, which must not read menu tables directly.
@Module({
  controllers: [MenuController, ModifiersController],
  providers: [MenuService, MenuItemsService, ModifiersService],
  exports: [MenuService],
})
export class MenuModule {}
