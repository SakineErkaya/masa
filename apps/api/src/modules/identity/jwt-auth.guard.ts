import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthenticatedRequest } from "./access-token";
import { ACCESS_COOKIE } from "./auth.cookies";
import { TokenService } from "./token.service";

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token: unknown = req.cookies?.[ACCESS_COOKIE];
    if (typeof token !== "string") throw new UnauthorizedException();
    try {
      req.user = await this.tokens.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedException();
    }
    return true;
  }
}
