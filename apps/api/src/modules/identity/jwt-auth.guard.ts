import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { AuthenticatedRequest } from "./access-token";
import { ACCESS_COOKIE } from "./auth.cookies";
import { DEVICE_ALLOWED_KEY, IS_PUBLIC_KEY } from "./auth.decorators";
import { TokenService } from "./token.service";

// Registered globally (APP_GUARD): forgetting a guard on a new route fails closed, not open
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = req.cookies?.[ACCESS_COOKIE];
    if (typeof token !== "string") throw new UnauthorizedException();
    try {
      req.user = await this.tokens.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedException();
    }
    // A tablet is signed in, but only where a route says so (403: the token is fine, the place isn't)
    const deviceAllowed = this.reflector.getAllAndOverride<boolean>(DEVICE_ALLOWED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (req.user.type === "device" && !deviceAllowed) throw new ForbiddenException();
    return true;
  }
}
