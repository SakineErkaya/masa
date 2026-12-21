import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from "@repo/shared/auth";
import type { Request, Response } from "express";
import type { Env } from "../../shared/config/env";
import { ZodValidationPipe } from "../../shared/validation/zod-validation.pipe";
import type { AccessTokenPayload } from "./access-token";
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from "./auth.cookies";
import { Public } from "./auth.decorators";
import { AuthService } from "./auth.service";
import { byBodyField, byIp, RateLimit } from "../../shared/rate-limit/rate-limit.decorator";
import { CurrentUser } from "./current-user.decorator";
import { PasswordResetService } from "./password-reset.service";

@Controller("auth")
export class AuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly auth: AuthService,
    private readonly passwordReset: PasswordResetService,
    config: ConfigService<Env, true>,
  ) {
    this.secureCookies = config.get("NODE_ENV", { infer: true }) === "production";
  }

  // Creates user + restaurant + OWNER membership, then signs in
  @Public()
  @RateLimit([{ name: "register-ip", limit: 5, windowSec: 3600, key: byIp }])
  @Post("register")
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.register(body);
    setAuthCookies(res, session, this.secureCookies);
    return session.profile;
  }

  // Tokens travel only in httpOnly cookies; the body carries the profile, never a token
  @Public()
  // Per e-mail stops guessing one account's password from many addresses; per IP, many accounts
  @RateLimit([
    { name: "login-ip", limit: 30, windowSec: 60, key: byIp },
    { name: "login-email", limit: 10, windowSec: 900, key: byBodyField("email") },
  ])
  @Post("login")
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.auth.login(body);
    setAuthCookies(res, session, this.secureCookies);
    return session.profile;
  }

  // Always 204, account or not. Per e-mail: nobody can flood one inbox with links.
  @Public()
  @RateLimit([
    { name: "reset-request-ip", limit: 10, windowSec: 3600, key: byIp },
    { name: "reset-request-email", limit: 3, windowSec: 3600, key: byBodyField("email") },
  ])
  @Post("password/forgot")
  @HttpCode(204)
  forgotPassword(@Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput) {
    this.passwordReset.request(body.email);
  }

  // Signs the user out everywhere; they sign in again with the new password
  @Public()
  @RateLimit([{ name: "reset-ip", limit: 20, windowSec: 3600, key: byIp }])
  @Post("password/reset")
  @HttpCode(204)
  resetPassword(@Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput) {
    return this.passwordReset.reset(body.token, body.password);
  }

  @Public()
  @RateLimit([{ name: "refresh-ip", limit: 60, windowSec: 60, key: byIp }])
  @Post("refresh")
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];
    if (typeof token !== "string") throw new UnauthorizedException();
    const session = await this.auth.refresh(token);
    setAuthCookies(res, session, this.secureCookies);
    return session.profile;
  }

  // Public: logging out must work even with an expired access token
  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token: unknown = req.cookies?.[REFRESH_COOKIE];
    if (typeof token === "string") await this.auth.logout(token);
    clearAuthCookies(res, this.secureCookies);
  }

  @Get("me")
  me(@CurrentUser() user: AccessTokenPayload) {
    return this.auth.me(user);
  }
}
