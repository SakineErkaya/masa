import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../identity/auth.decorators";
import { MenuService } from "./menu.service";

// The only menu route open without signing in. A separate controller, so @Public() can never
// end up on the panel's routes by accident.
@Public()
@Controller("public/restaurants/:slug/menu")
export class PublicMenuController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  getMenu(@Param("slug") slug: string) {
    return this.menu.getPublicMenu(slug);
  }
}
