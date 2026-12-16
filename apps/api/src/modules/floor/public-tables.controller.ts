import { Controller, Get, Param } from "@nestjs/common";
import { Public } from "../identity/auth.decorators";
import { TablesService } from "./tables.service";

// Open to guests, like the public menu
@Public()
@Controller("public/restaurants/:slug/tables")
export class PublicTablesController {
  constructor(private readonly tables: TablesService) {}

  @Get(":code")
  getTable(@Param("slug") slug: string, @Param("code") code: string) {
    return this.tables.getPublicTable(slug, code);
  }
}
