import type { Role } from "@repo/shared/auth";

// What staff call each other, not the enum names
export const roleLabel: Record<Role, string> = {
  OWNER: "Sahip",
  MANAGER: "Müdür",
  WAITER: "Garson",
  KITCHEN: "Mutfak",
  CASHIER: "Kasiyer",
};

// UI hint only: the API checks roles on every write anyway
export function canEditMenu(role: Role): boolean {
  return role === "OWNER" || role === "MANAGER";
}

// Revenue is the owner's and the manager's business, not shown to the rest of the staff
export function canSeeSales(role: Role): boolean {
  return role === "OWNER" || role === "MANAGER";
}
