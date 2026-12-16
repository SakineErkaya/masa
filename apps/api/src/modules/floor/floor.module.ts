import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module";
import { PublicTablesController } from "./public-tables.controller";
import { TablesController } from "./tables.controller";
import { TablesService } from "./tables.service";

// Tables and their QR codes. Exports TablesService for the ordering module, which must not
// read the Table table directly.
@Module({
  imports: [TenancyModule],
  controllers: [PublicTablesController, TablesController],
  providers: [TablesService],
  exports: [TablesService],
})
export class FloorModule {}
