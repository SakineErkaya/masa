import { Module } from "@nestjs/common";
import { FloorModule } from "../floor/floor.module";
import { MenuModule } from "../menu/menu.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { CheckLedger } from "./application/check-ledger";
import { GuestTableService } from "./application/guest-table.service";
import { KitchenTicketsService } from "./application/kitchen-tickets.service";
import { PlaceOrderService } from "./application/place-order.service";
import { SalesQuery } from "./application/sales-query";
import { StaffOrdersService } from "./application/staff-orders.service";
import { TableInUseRegistration } from "./application/table-in-use";
import { WaiterCallsService } from "./application/waiter-calls.service";
import { CheckRepository } from "./infrastructure/check-repository";
import { GuestOrdersController } from "./presentation/guest-orders.controller";
import { KitchenController } from "./presentation/kitchen.controller";
import { StaffOrdersController } from "./presentation/staff-orders.controller";
import { WaiterCallsController } from "./presentation/waiter-calls.controller";

// Rich module: domain (pure rules) <- application (use cases) <- presentation (HTTP).
// Tables and the menu are reached only through the services their modules export; billing
// reaches checks the same way, through CheckLedger.
@Module({
  imports: [FloorModule, MenuModule, RealtimeModule],
  controllers: [GuestOrdersController, StaffOrdersController, KitchenController, WaiterCallsController],
  providers: [
    GuestTableService,
    PlaceOrderService,
    StaffOrdersService,
    KitchenTicketsService,
    CheckRepository,
    CheckLedger,
    TableInUseRegistration,
    WaiterCallsService,
    SalesQuery,
  ],
  // CheckLedger for billing; SalesQuery (read-only) for reporting
  exports: [CheckLedger, SalesQuery],
})
export class OrderingModule {}
