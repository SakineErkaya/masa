import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import {
  AVAILABILITY_SETTERS,
  createCategorySchema,
  setAvailabilitySchema,
  createMenuItemSchema,
  updateCategorySchema,
  updateMenuItemSchema,
  type CreateCategoryInput,
  type CreateMenuItemInput,
  type SetAvailabilityInput,
  type UpdateCategoryInput,
  type UpdateMenuItemInput,
} from "@repo/shared/menu";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload, ActorTokenPayload } from "../identity/access-token";
import { DeviceAllowed, Roles } from "../identity/auth.decorators";
import { CurrentActor, CurrentUser } from "../identity/current-user.decorator";
import { MenuItemsService } from "./menu-items.service";
import { MenuService } from "./menu.service";

// Reading the menu: every member (waiters and the kitchen need it too).
// Changing it: owners and managers; the kitchen only marks items sold out. The restaurant always comes from the access token.
// ParseUUIDPipe turns a malformed id into a 400 before it reaches the database.
@Controller("menu")
export class MenuController {
  constructor(
    private readonly menu: MenuService,
    private readonly items: MenuItemsService,
  ) {}

  // The kitchen tablet reads it for the sold-out panel
  @Get()
  @DeviceAllowed()
  getMenu(@CurrentActor() actor: ActorTokenPayload) {
    return this.menu.getMenu(actor.restaurantId);
  }

  @Post("categories")
  @Roles("OWNER", "MANAGER")
  createCategory(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(createCategorySchema)) body: CreateCategoryInput,
  ) {
    return this.menu.createCategory(user.restaurantId, body);
  }

  @Patch("categories/:id")
  @Roles("OWNER", "MANAGER")
  updateCategory(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCategorySchema)) body: UpdateCategoryInput,
  ) {
    return this.menu.updateCategory(user.restaurantId, id, body);
  }

  @Delete("categories/:id")
  @Roles("OWNER", "MANAGER")
  @HttpCode(204)
  archiveCategory(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.menu.archiveCategory(user.restaurantId, id);
  }

  @Post("items")
  @Roles("OWNER", "MANAGER")
  createItem(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(createMenuItemSchema)) body: CreateMenuItemInput,
  ) {
    return this.items.create(user.restaurantId, body);
  }

  @Patch("items/:id")
  @Roles("OWNER", "MANAGER")
  updateItem(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateMenuItemSchema)) body: UpdateMenuItemInput,
  ) {
    return this.items.update(user.restaurantId, id, body);
  }

  // Its own endpoint, so the kitchen can mark sold out without being able to change prices
  @Put("items/:id/availability")
  @Roles(...AVAILABILITY_SETTERS)
  @DeviceAllowed()
  @HttpCode(204)
  setAvailability(
    @CurrentActor() actor: ActorTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(setAvailabilitySchema)) body: SetAvailabilityInput,
  ) {
    return this.items.setAvailability(actor.restaurantId, id, body.isAvailable);
  }

  @Delete("items/:id")
  @Roles("OWNER", "MANAGER")
  @HttpCode(204)
  archiveItem(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.items.archive(user.restaurantId, id);
  }
}
