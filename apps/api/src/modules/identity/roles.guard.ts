import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Role } from "../../generated/prisma/enums";
import type { AuthenticatedRequest } from "./access-token";
import { ROLES_KEY } from "./auth.decorators";

// Runs after JwtAuthGuard (registration order), so req.user is already set
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true; // any authenticated member

    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    // No user on a role-restricted route (e.g. also marked @Public) -> deny, never allow
    if (!user || !roles.includes(user.role)) throw new ForbiddenException();
    return true;
  }
}
