import { Module } from "@nestjs/common";
import { MembershipsService } from "./memberships.service";
import { RestaurantsController } from "./restaurants.controller";
import { RestaurantsService } from "./restaurants.service";

@Module({
  controllers: [RestaurantsController],
  providers: [MembershipsService, RestaurantsService],
  exports: [MembershipsService, RestaurantsService],
})
export class TenancyModule {}
