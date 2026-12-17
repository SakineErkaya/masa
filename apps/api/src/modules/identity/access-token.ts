import type { Request } from "express";
import type { Role } from "../../generated/prisma/enums";

// `type` leaves room for device logins (kitchen tablet PIN) later
export type AccessTokenPayload = {
  sub: string;
  type: "user";
  restaurantId: string;
  role: Role;
};

// After verification: jsonwebtoken adds the expiry (seconds since the epoch)
export type VerifiedAccessToken = AccessTokenPayload & { exp: number };

export type AuthenticatedRequest = Request & { user?: VerifiedAccessToken };
