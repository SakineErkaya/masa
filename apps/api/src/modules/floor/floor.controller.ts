import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import {
  FLOOR_EDITORS,
  createAreaSchema,
  createTableSchema,
  saveLayoutSchema,
  updateAreaSchema,
  updateTableSchema,
  type CreateAreaInput,
  type CreateTableInput,
  type SaveLayoutInput,
  type UpdateAreaInput,
  type UpdateTableInput,
} from "@repo/shared/floor";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload } from "../identity/access-token";
import { Roles } from "../identity/auth.decorators";
import { CurrentUser } from "../identity/current-user.decorator";
import { FloorService } from "./floor.service";

// The floor plan: every member may look at it (waiters will use it), owners and managers change it.
// QR codes have their own endpoint, for editors only.
@Controller("floor")
export class FloorController {
  constructor(private readonly floor: FloorService) {}

  @Get()
  get(@CurrentUser() user: AccessTokenPayload) {
    return this.floor.getFloor(user.restaurantId);
  }

  @Get("codes")
  @Roles(...FLOOR_EDITORS)
  codes(@CurrentUser() user: AccessTokenPayload) {
    return this.floor.codes(user.restaurantId);
  }

  @Post("areas")
  @Roles(...FLOOR_EDITORS)
  createArea(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(createAreaSchema)) body: CreateAreaInput,
  ) {
    return this.floor.createArea(user.restaurantId, body);
  }

  @Patch("areas/:id")
  @Roles(...FLOOR_EDITORS)
  updateArea(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateAreaSchema)) body: UpdateAreaInput,
  ) {
    return this.floor.updateArea(user.restaurantId, id, body);
  }

  @Delete("areas/:id")
  @Roles(...FLOOR_EDITORS)
  @HttpCode(204)
  archiveArea(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.floor.archiveArea(user.restaurantId, id);
  }

  @Put("areas/:id/layout")
  @Roles(...FLOOR_EDITORS)
  saveLayout(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(saveLayoutSchema)) body: SaveLayoutInput,
  ) {
    return this.floor.saveLayout(user.restaurantId, id, body);
  }

  @Post("tables")
  @Roles(...FLOOR_EDITORS)
  createTable(
    @CurrentUser() user: AccessTokenPayload,
    @Body(new ZodValidationPipe(createTableSchema)) body: CreateTableInput,
  ) {
    return this.floor.createTable(user.restaurantId, body);
  }

  @Patch("tables/:id")
  @Roles(...FLOOR_EDITORS)
  updateTable(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateTableSchema)) body: UpdateTableInput,
  ) {
    return this.floor.updateTable(user.restaurantId, id, body);
  }

  @Delete("tables/:id")
  @Roles(...FLOOR_EDITORS)
  @HttpCode(204)
  archiveTable(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.floor.archiveTable(user.restaurantId, id);
  }

  @Post("tables/:id/code")
  @Roles(...FLOOR_EDITORS)
  replaceCode(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.floor.replaceCode(user.restaurantId, id);
  }
}
