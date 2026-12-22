import { Controller, Get } from "@nestjs/common";
import type { ActorTokenPayload } from "../../identity/access-token";
import { DeviceAllowed } from "../../identity/auth.decorators";
import { CurrentActor } from "../../identity/current-user.decorator";
import { KitchenTicketsService } from "../application/kitchen-tickets.service";

// Every member may look at the kitchen screen. Moving items goes through POST /orders/items/status,
// which checks the role for each step. Kitchen tablets too.
@Controller("kitchen")
@DeviceAllowed()
export class KitchenController {
  constructor(private readonly tickets: KitchenTicketsService) {}

  @Get("tickets")
  list(@CurrentActor() actor: ActorTokenPayload) {
    return this.tickets.list(actor.restaurantId);
  }
}
