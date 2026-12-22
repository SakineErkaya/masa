import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  createPairingSchema,
  DEVICE_MANAGERS,
  pairDeviceSchema,
  type CreatePairingInput,
  type PairDeviceInput,
} from "@repo/shared/device";
import type { Request, Response } from "express";
import type { Env } from "../../shared/config/env";
import { byIp, RateLimit } from "../../shared/rate-limit/rate-limit.decorator";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload, ActorTokenPayload } from "./access-token";
import { clearDeviceCookies, DEVICE_COOKIE, setDeviceCookies } from "./auth.cookies";
import { DeviceAllowed, Public, Roles } from "./auth.decorators";
import { CurrentActor, CurrentUser } from "./current-user.decorator";
import { DevicesService } from "./devices.service";

// The tablet's own sign-in, next to a person's /auth routes (and under /api/auth, where the
// refresh cookies are sent)
@Controller("auth/device")
export class DeviceAuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly devices: DevicesService,
    config: ConfigService<Env, true>,
  ) {
    this.secureCookies = config.get("NODE_ENV", { infer: true }) === "production";
  }

  // Per IP: guessing a live code takes millions of tries; this allows ten a minute
  @Public()
  @RateLimit([{ name: "device-pair-ip", limit: 10, windowSec: 60, key: byIp }])
  @Post("pair")
  @HttpCode(200)
  async pair(@Body(new ZodValidationPipe(pairDeviceSchema)) body: PairDeviceInput, @Res({ passthrough: true }) res: Response) {
    const session = await this.devices.pair(body.code);
    setDeviceCookies(res, session, this.secureCookies);
    return session.profile;
  }

  @Public()
  @RateLimit([{ name: "device-refresh-ip", limit: 60, windowSec: 60, key: byIp }])
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token: unknown = req.cookies?.[DEVICE_COOKIE];
    if (typeof token !== "string") throw new UnauthorizedException();
    const session = await this.devices.refresh(token);
    setDeviceCookies(res, session, this.secureCookies);
    return session.profile;
  }

  // Public: unpairing from the tablet must work with an expired access token too
  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token: unknown = req.cookies?.[DEVICE_COOKIE];
    if (typeof token === "string") await this.devices.signOut(token);
    clearDeviceCookies(res, this.secureCookies);
  }

  // The tablet's /auth/me
  @Get()
  @DeviceAllowed()
  me(@CurrentActor() actor: ActorTokenPayload) {
    if (actor.type !== "device") throw new ForbiddenException();
    return this.devices.profile(actor.restaurantId, actor.sub);
  }
}

// The manager's side: pair a tablet, see the paired ones, unpair one
@Controller("devices")
@Roles(...DEVICE_MANAGERS)
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.devices.list(user.restaurantId);
  }

  @Post("pairings")
  @RateLimit([{ name: "device-pairing-ip", limit: 20, windowSec: 3600, key: byIp }])
  create(@CurrentUser() user: AccessTokenPayload, @Body(new ZodValidationPipe(createPairingSchema)) body: CreatePairingInput) {
    return this.devices.createPairing(user.restaurantId, user.sub, body.name);
  }

  @Delete(":id")
  @HttpCode(204)
  revoke(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.devices.revoke(user.restaurantId, id);
  }
}
