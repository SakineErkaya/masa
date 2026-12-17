import { Module } from "@nestjs/common";
import { FloorModule } from "../floor/floor.module";
import { MenuModule } from "../menu/menu.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { GuestTableService } from "./application/guest-table.service";
import { PlaceOrderService } from "./application/place-order.service";
import { StaffOrdersService } from "./application/staff-orders.service";
import { CheckRepository } from "./infrastructure/check-repository";
import { GuestOrdersController } from "./presentation/guest-orders.controller";
import { StaffOrdersController } from "./presentation/staff-orders.controller";

// Rich module: domain (pure rules) <- application (use cases) <- presentation (HTTP).
// Tables and the menu are reached only through the services their modules export.
@Module({
  imports: [FloorModule, MenuModule, RealtimeModule],
  controllers: [GuestOrdersController, StaffOrdersController],
  providers: [GuestTableService, PlaceOrderService, StaffOrdersService, CheckRepository],
})
export class OrderingModule {}
