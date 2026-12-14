import { SetMetadata } from "@nestjs/common";
import type { Role } from "../../generated/prisma/enums";

export const IS_PUBLIC_KEY = "auth:isPublic";
export const ROLES_KEY = "auth:roles";

// Every route requires a valid access token unless marked @Public()
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// Restricts a route to the listed roles; no hierarchy, each route names its roles explicitly
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
