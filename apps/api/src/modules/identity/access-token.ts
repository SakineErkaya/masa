import type { Request } from "express";
import type { Role } from "../../generated/prisma/enums";

// A person's login
export type AccessTokenPayload = {
  sub: string;
  type: "user";
  restaurantId: string;
  role: Role;
};

// A kitchen tablet paired with a code: `sub` is the device's id, never a user's
export type DeviceTokenPayload = {
  sub: string;
  type: "device";
  restaurantId: string;
  role: "KITCHEN";
};

// Either one; only routes marked @DeviceAllowed() ever see a device
export type ActorTokenPayload = AccessTokenPayload | DeviceTokenPayload;

// After verification: jsonwebtoken adds the expiry (seconds since the epoch)
export type VerifiedAccessToken = AccessTokenPayload & { exp: number };
export type VerifiedActorToken = ActorTokenPayload & { exp: number };

export type AuthenticatedRequest = Request & { user?: VerifiedActorToken };
