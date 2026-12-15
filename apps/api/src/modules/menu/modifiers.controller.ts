import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import {
  createModifierGroupSchema,
  createModifierSchema,
  setItemModifierGroupsSchema,
  updateModifierGroupSchema,
  updateModifierSchema,
  type CreateModifierGroupInput,
  type CreateModifierInput,
  type SetItemModifierGroupsInput,
  type UpdateModifierGroupInput,
  type UpdateModifierInput,
} from "@repo/shared/menu";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload } from "../identity/access-token";
import { Roles } from "../identity/auth.decorators";
import { CurrentUser } from "../identity/current-user.decorator";
import { ModifiersService } from "./modifiers.service";

// Same rules as MenuController: everyone reads, owners and managers write
@Controller("menu")
export class ModifiersController {
  constructor(private readonly modifiers: ModifiersService) {}

  @Get("modifier-groups")
  listGroups(@CurrentUser() user: AccessTokenPayload) {
    return this.modifiers.listGroups(user.restaurantId);
  }

  @Post("modifier-groups")
  @Roles("OWNER", "MANAGER")
  createGroup(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(createModifierGroupSchema)) body: CreateModifierGroupInput,
  ) {
    return this.modifiers.createGroup(user.restaurantId, body);
  }

  @Patch("modifier-groups/:id")
  @Roles("OWNER", "MANAGER")
  updateGroup(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateModifierGroupSchema)) body: UpdateModifierGroupInput,
  ) {
    return this.modifiers.updateGroup(user.restaurantId, id, body);
  }

  @Delete("modifier-groups/:id")
  @Roles("OWNER", "MANAGER")
  @HttpCode(204)
  archiveGroup(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.modifiers.archiveGroup(user.restaurantId, id);
  }

  @Post("modifier-groups/:id/modifiers")
  @Roles("OWNER", "MANAGER")
  createModifier(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) groupId: string,
    @Body(new ZodValidationPipe(createModifierSchema)) body: CreateModifierInput,
  ) {
    return this.modifiers.createModifier(user.restaurantId, groupId, body);
  }

  @Patch("modifiers/:id")
  @Roles("OWNER", "MANAGER")
  updateModifier(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateModifierSchema)) body: UpdateModifierInput,
  ) {
    return this.modifiers.updateModifier(user.restaurantId, id, body);
  }

  @Delete("modifiers/:id")
  @Roles("OWNER", "MANAGER")
  @HttpCode(204)
  archiveModifier(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.modifiers.archiveModifier(user.restaurantId, id);
  }

  // PUT: the body is the item's complete list of groups, not a change to it
  @Put("items/:id/modifier-groups")
  @Roles("OWNER", "MANAGER")
  setItemGroups(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(setItemModifierGroupsSchema)) body: SetItemModifierGroupsInput,
  ) {
    return this.modifiers.setItemGroups(user.restaurantId, id, body.groupIds);
  }
}
