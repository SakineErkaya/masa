import type { Request } from "express";
import type { Role } from "../../generated/prisma/enums";

// `type` leaves room for device logins (kitchen tablet PIN) later
export type AccessTokenPayload = {
  sub: string;
  type: "user";
  restaurantId: string;
  role: Role;
};

export type AuthenticatedRequest = Request & { user?: AccessTokenPayload };
