import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { PAYMENT_TAKERS, recordPaymentSchema } from "@repo/shared/billing";
import { z } from "zod";
import { validationError } from "../../../shared/validation/validation-error";
import { ZodValidationPipe } from "../../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload } from "../../identity/access-token";
import { Roles } from "../../identity/auth.decorators";
import { CurrentUser } from "../../identity/current-user.decorator";
import { BillingService } from "../application/billing.service";

const isUUID = (value: string | undefined): value is string => z.uuid().safeParse(value).success;

// The cash desk. Bills show money, so only those who take it see them.
@Controller()
@Roles(...PAYMENT_TAKERS)
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get("bills")
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.billing.list(user.restaurantId);
  }

  @Get("checks/:id/bill")
  bill(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.billing.bill(user.restaurantId, id);
  }

  @Post("checks/:id/payments")
  @HttpCode(200)
  recordPayment(
    @CurrentUser() user: AccessTokenPayload,
    @Param("id", ParseUUIDPipe) id: string,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(recordPaymentSchema)) body: z.output<typeof recordPaymentSchema>,
  ) {
    // Required, so no screen can forget it
    if (!isUUID(idempotencyKey)) throw validationError({ "idempotency-key": ["Must be a UUID"] });
    return this.billing.recordPayment(user.restaurantId, id, user.sub, idempotencyKey, body);
  }

  @Post("payments/:id/void")
  @HttpCode(200)
  voidPayment(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.billing.voidPayment(user.restaurantId, id, user.sub);
  }

  @Post("checks/:id/close")
  @HttpCode(204)
  close(@CurrentUser() user: AccessTokenPayload, @Param("id", ParseUUIDPipe) id: string) {
    return this.billing.close(user.restaurantId, id);
  }
}
