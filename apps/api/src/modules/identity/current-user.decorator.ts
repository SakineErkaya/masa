import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { AuthenticatedRequest, VerifiedAccessToken } from "./access-token";

// Only valid behind JwtAuthGuard, which sets req.user
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): VerifiedAccessToken => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new Error("CurrentUser used on a route without JwtAuthGuard");
    return user;
  },
);
