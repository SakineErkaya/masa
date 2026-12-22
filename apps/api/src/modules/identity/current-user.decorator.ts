import { createParamDecorator, ExecutionContext, ForbiddenException } from "@nestjs/common";
import type { AuthenticatedRequest, VerifiedAccessToken, VerifiedActorToken } from "./access-token";

const caller = (context: ExecutionContext): VerifiedActorToken => {
  const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
  if (!user) throw new Error("CurrentUser used on a route without JwtAuthGuard");
  return user;
};

// A person. Only valid behind JwtAuthGuard, which sets req.user. A device never gets here unless a
// route is @DeviceAllowed() and still reads a user: refused, so a device id can't pass as a user id.
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): VerifiedAccessToken => {
  const user = caller(context);
  if (user.type !== "user") throw new ForbiddenException();
  return user;
});

// A person or a paired tablet, on @DeviceAllowed() routes
export const CurrentActor = createParamDecorator((_data: unknown, context: ExecutionContext): VerifiedActorToken => caller(context));
