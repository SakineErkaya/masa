import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import {
  CHECK_CLOSERS,
  openCheckSchema,
  ORDER_DECIDERS,
  setItemStatusSchema,
  type OpenCheckInput,
  type SetItemStatusInput,
} from "@repo/shared/ordering";
import { ZodValidationPipe } from "../../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload } from "../../identity/access-token";
import { Roles } from "../../identity/auth.decorators";
import { CurrentUser } from "../../identity/current-user.decorator";
import { StaffOrdersService } from "../application/staff-orders.service";

// Every member sees the orders. Deciding about guests is for those on the floor, not the kitchen.
@Controller()
export class StaffOrdersController {
  constructor(private readonly orders: StaffOrdersService) {}

  @Get("orders")
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.orders.list(user.restaurantId);
  }

  @Post("orders/:id/accept")
  @Roles(...ORDER_DECIDERS)
  @HttpCode(204)
  accept(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.orders.accept(user.restaurantId, id, user.sub);
  }

  @Post("orders/:id/reject")
  @Roles(...ORDER_DECIDERS)
  @HttpCode(204)
  reject(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.orders.reject(user.restaurantId, id);
  }

  // Which roles may do it depends on the new status, so the service decides, not @Roles()
  @Post("orders/items/status")
  @HttpCode(204)
  setItemStatus(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(setItemStatusSchema)) body: SetItemStatusInput,
  ) {
    return this.orders.setItemStatus(user.restaurantId, user.role, body);
  }

  @Post("checks")
  @Roles(...ORDER_DECIDERS)
  @HttpCode(200)
  openCheck(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(openCheckSchema)) body: OpenCheckInput,
  ) {
    return this.orders.openCheck(user.restaurantId, body.tableId, user.sub);
  }

  @Post("checks/:id/close")
  @Roles(...CHECK_CLOSERS)
  @HttpCode(204)
  closeCheck(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.orders.closeCheck(user.restaurantId, id);
  }
}
