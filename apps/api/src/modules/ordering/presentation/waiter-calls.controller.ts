import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { WAITER_CALL_HANDLERS } from "@repo/shared/ordering";
import type { AccessTokenPayload } from "../../identity/access-token";
import { Roles } from "../../identity/auth.decorators";
import { CurrentUser } from "../../identity/current-user.decorator";
import { WaiterCallsService } from "../application/waiter-calls.service";

// The floor's side of "Garson çağır": the open calls, and "Gittim"
@Controller("waiter-calls")
@Roles(...WAITER_CALL_HANDLERS)
export class WaiterCallsController {
  constructor(private readonly calls: WaiterCallsService) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.calls.list(user.restaurantId);
  }

  @Post(":id/resolve")
  @HttpCode(204)
  resolve(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.calls.resolve(user.restaurantId, id, user.sub);
  }
}
