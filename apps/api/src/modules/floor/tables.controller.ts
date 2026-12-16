import { Controller, Get } from "@nestjs/common";
import type { AccessTokenPayload } from "../identity/access-token";
import { CurrentUser } from "../identity/current-user.decorator";
import { TablesService } from "./tables.service";

// Every member may see the tables. QR codes are not included: they are only needed for printing.
@Controller("tables")
export class TablesController {
  constructor(private readonly tables: TablesService) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.tables.list(user.restaurantId);
  }
}
