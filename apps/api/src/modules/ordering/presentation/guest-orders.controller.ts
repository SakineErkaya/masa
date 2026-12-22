import { Body, Controller, Delete, Get, Header, Headers, HttpCode, Param, Post, Req, Res } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  callWaiterSchema,
  joinTableSchema,
  placeOrderSchema,
  type CallWaiterInput,
  type JoinTableInput,
  type PlaceOrderInput,
} from "@repo/shared/ordering";
import type { Request, Response } from "express";
import { z } from "zod";
import type { Env } from "../../../shared/config/env";
import { validationError } from "../../../shared/validation/validation-error";
import { ZodValidationPipe } from "../../../shared/validation/zod-validation.pipe";
import { Public } from "../../identity/auth.decorators";
import { TicketService } from "../../realtime/ticket.service";
import { GuestTableService, type GuestAddress } from "../application/guest-table.service";
import { PlaceOrderService } from "../application/place-order.service";
import { WaiterCallsService } from "../application/waiter-calls.service";
import { byCookie, byIp, RateLimit } from "../../../shared/rate-limit/rate-limit.decorator";

const GUEST_COOKIE = "guest_token";
// Longer than any meal; admission itself already ends when the check closes
const GUEST_COOKIE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

// A restaurant's guests may all share one Wi-Fi, so IP limits are generous; the phone's own
// session is the tighter key where there is one
const readLimit = { name: "public-read-ip", limit: 600, windowSec: 60, key: byIp };
const byPhone = byCookie(GUEST_COOKIE);

// Open to guests. The table comes from the QR address, the phone from its cookie.
// Every change answers with the new state, so the phone needs no second request.
@Public()
@Controller("public/restaurants/:slug/tables/:code")
export class GuestOrdersController {
  constructor(
    private readonly guests: GuestTableService,
    private readonly orders: PlaceOrderService,
    private readonly config: ConfigService<Env, true>,
    private readonly tickets: TicketService,
    private readonly calls: WaiterCallsService,
  ) {}

  @RateLimit([readLimit])
  @Get("state")
  @Header("Cache-Control", "no-store")
  getState(@Param("slug") slug: string, @Param("code") code: string, @Req() req: Request) {
    return this.guests.getState(addressOf(slug, code, req));
  }

  @RateLimit([{ name: "guest-session-ip", limit: 60, windowSec: 60, key: byIp }])
  @Post("session")
  @HttpCode(200)
  async startSession(
    @Param("slug") slug: string,
    @Param("code") code: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const address = addressOf(slug, code, req);
    const token = await this.guests.startSession(address);
    if (token) {
      res.cookie(GUEST_COOKIE, token, {
        // Not readable by scripts, not sent from other sites, and only to the guest endpoints
        httpOnly: true,
        sameSite: "lax",
        secure: this.config.get("NODE_ENV", { infer: true }) === "production",
        path: "/api/public",
        maxAge: GUEST_COOKIE_MAX_AGE_MS,
      });
    }
    return this.guests.getState({ ...address, token: token ?? address.token });
  }

  // Wrong codes also lock the table's code after a few tries (GuestTableService)
  @RateLimit([{ name: "guest-join-ip", limit: 30, windowSec: 60, key: byIp }])
  @Post("join")
  @HttpCode(200)
  async join(
    @Param("slug") slug: string,
    @Param("code") code: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(joinTableSchema)) body: JoinTableInput,
  ) {
    const address = addressOf(slug, code, req);
    await this.guests.join(address, body.code);
    return this.guests.getState(address);
  }

  @RateLimit([
    { name: "guest-order-phone", limit: 10, windowSec: 60, key: byPhone },
    { name: "guest-order-ip", limit: 120, windowSec: 60, key: byIp },
  ])
  @Post("orders")
  @HttpCode(200)
  async placeOrder(
    @Param("slug") slug: string,
    @Param("code") code: string,
    @Req() req: Request,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(placeOrderSchema)) body: PlaceOrderInput,
  ) {
    const address = addressOf(slug, code, req);
    // Required, so no client can forget it
    if (!isUUID(idempotencyKey)) throw validationError({ "idempotency-key": ["Must be a UUID"] });
    await this.orders.place(address, idempotencyKey, body);
    return this.guests.getState(address);
  }

  // Per phone: a joke can ring a few times, not keep ringing. A second call while one is open
  // finds the open one, so it doesn't ring twice anyway.
  @RateLimit([
    { name: "guest-call-phone", limit: 6, windowSec: 60, key: byPhone },
    { name: "guest-call-ip", limit: 120, windowSec: 60, key: byIp },
  ])
  @Post("call")
  @HttpCode(200)
  callWaiter(
    @Param("slug") slug: string,
    @Param("code") code: string,
    @Req() req: Request,
    @Body(new ZodValidationPipe(callWaiterSchema)) body: CallWaiterInput,
  ) {
    return this.calls.call(addressOf(slug, code, req), body.reason);
  }

  @RateLimit([
    { name: "guest-call-phone", limit: 6, windowSec: 60, key: byPhone },
    { name: "guest-call-ip", limit: 120, windowSec: 60, key: byIp },
  ])
  @Delete("call")
  @HttpCode(200)
  cancelCall(@Param("slug") slug: string, @Param("code") code: string, @Req() req: Request) {
    return this.calls.cancel(addressOf(slug, code, req));
  }

  // Live updates of this table only. Needs the phone's session, like ordering does: someone who
  // only looks at the menu has nothing to follow.
  @RateLimit([
    { name: "guest-ticket-phone", limit: 30, windowSec: 60, key: byPhone },
    { name: "guest-ticket-ip", limit: 300, windowSec: 60, key: byIp },
  ])
  @Post("ticket")
  @HttpCode(200)
  async ticket(@Param("slug") slug: string, @Param("code") code: string, @Req() req: Request) {
    const { restaurantId, tableId } = await this.guests.requireSession(addressOf(slug, code, req));
    return this.tickets.grant({ type: "guest", restaurantId, tableId });
  }
}

// @Headers() takes no pipe, unlike @Param() and @Body()
const isUUID = (value: string | undefined): value is string => z.uuid().safeParse(value).success;

function addressOf(slug: string, code: string, req: Request): GuestAddress {
  const token: unknown = req.cookies?.[GUEST_COOKIE];
  return { slug, code, token: typeof token === "string" ? token : undefined };
}
