import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../identity/auth.decorators";
import { MenuService } from "./menu.service";
import { byIp, RateLimit } from "../../shared/rate-limit/rate-limit.decorator";

// The only menu route open without signing in. A separate controller, so @Public() can never
// end up on the panel's routes by accident.
@Public()
@Controller("public/restaurants/:slug/menu")
export class PublicMenuController {
  constructor(private readonly menu: MenuService) {}

  // Generous: a full restaurant behind one Wi-Fi is one IP
  @RateLimit([{ name: "public-read-ip", limit: 600, windowSec: 60, key: byIp }])
  @Get()
  getMenu(@Param("slug") slug: string) {
    return this.menu.getPublicMenu(slug);
  }
}
