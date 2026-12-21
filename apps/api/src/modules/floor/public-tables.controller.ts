import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../identity/auth.decorators";
import { TablesService } from "./tables.service";
import { byIp, RateLimit } from "../../shared/rate-limit/rate-limit.decorator";

// Open to guests, like the public menu
@Public()
@Controller("public/restaurants/:slug/tables")
export class PublicTablesController {
  constructor(private readonly tables: TablesService) {}

  @RateLimit([{ name: "public-read-ip", limit: 600, windowSec: 60, key: byIp }])
  @Get(":code")
  getTable(@Param("slug") slug: string, @Param("code") code: string) {
    return this.tables.getPublicTable(slug, code);
  }
}
