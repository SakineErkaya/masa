import { Module } from "@nestjs/common";
import { BillingModule } from "../billing/billing.module";
import { OrderingModule } from "../ordering/ordering.module";
import { TenancyModule } from "../tenancy/tenancy.module";
import { ReportingController } from "./reporting.controller";
import { ReportingService } from "./reporting.service";

// Reads only, through the query services the owning modules export: no table of its own and
// no access to theirs. If the queries ever get slow, a summary table can replace them here.
@Module({
  imports: [OrderingModule, BillingModule, TenancyModule],
  controllers: [ReportingController],
  providers: [ReportingService],
})
export class ReportingModule {}
