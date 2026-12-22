import { SetMetadata } from "@nestjs/common";
import type { Role } from "../../generated/prisma/enums";

export const IS_PUBLIC_KEY = "auth:isPublic";
export const ROLES_KEY = "auth:roles";
export const DEVICE_ALLOWED_KEY = "auth:deviceAllowed";

// Every route requires a valid access token unless marked @Public()
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// Restricts a route to the listed roles; no hierarchy, each route names its roles explicitly
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

// A paired kitchen tablet may call this route too. Without it a device token is refused, so a new
// route is closed to tablets until someone decides otherwise. Read the caller with @CurrentActor().
export const DeviceAllowed = () => SetMetadata(DEVICE_ALLOWED_KEY, true);
