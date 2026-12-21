import { Controller, Get } from "@nestjs/common";
import type { AccessTokenPayload } from "../../identity/access-token";
import { CurrentUser } from "../../identity/current-user.decorator";
import { KitchenTicketsService } from "../application/kitchen-tickets.service";

// Every member may look at the kitchen screen. Moving items goes through POST /orders/items/status,
// which checks the role for each step.
@Controller("kitchen")
export class KitchenController {
  constructor(private readonly tickets: KitchenTicketsService) {}

  @Get("tickets")
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.tickets.list(user.restaurantId);
  }
}
