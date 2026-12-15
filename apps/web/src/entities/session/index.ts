// Public API of the session entity (client-safe). Server-only: ./index.server
export type { AuthProfile as Session, Role } from "@repo/shared/auth";
export { canEditMenu, canSeeSales, roleLabel } from "./model/role-label";
