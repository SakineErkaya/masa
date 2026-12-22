import { Module } from "@nestjs/common";
import { TenancyModule } from "../tenancy/tenancy.module";
import { FloorController } from "./floor.controller";
import { FloorService } from "./floor.service";
import { PublicTablesController } from "./public-tables.controller";
import { TableUsage } from "./table-usage";
import { TablesController } from "./tables.controller";
import { TablesService } from "./tables.service";

// Areas, tables, the floor plan and the tables' QR codes. Exports TablesService for the ordering
// module, which must not read the Table table directly, and TableUsage, where modules that use
// tables say when one can't be archived.
@Module({
  imports: [TenancyModule],
  controllers: [PublicTablesController, TablesController, FloorController],
  providers: [TablesService, FloorService, TableUsage],
  exports: [TablesService, TableUsage],
})
export class FloorModule {}
