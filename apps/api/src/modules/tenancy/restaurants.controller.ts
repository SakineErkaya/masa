import { Body, Controller, Get, Patch } from "@nestjs/common";
import { updateRestaurantSchema, type UpdateRestaurantInput } from "@repo/shared/restaurant";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload } from "../identity/access-token";
import { Roles } from "../identity/auth.decorators";
import { CurrentUser } from "../identity/current-user.decorator";
import { RestaurantsService } from "./restaurants.service";

// The restaurant always comes from the access token, never from the URL or body
@Controller("restaurants/current")
export class RestaurantsController {
  constructor(private readonly restaurants: RestaurantsService) {}

  @Get()
  find(@CurrentUser() user: AccessTokenPayload) {
    return this.restaurants.findCurrent(user.restaurantId);
  }

  @Patch()
  @Roles("OWNER", "MANAGER")
  update(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(updateRestaurantSchema)) body: UpdateRestaurantInput,
  ) {
    return this.restaurants.rename(user.restaurantId, body.name);
  }
}
