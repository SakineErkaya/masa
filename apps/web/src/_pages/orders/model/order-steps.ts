import type { Role } from "@repo/shared/auth";
import { canDecideOrders, canSetItemStatus, type ItemStatus, type ItemStep, type OrderState, type StaffOrder } from "@repo/shared/ordering";

// Staff words; the guest's screen says the same things more politely
export const stateLabel: Record<OrderState, string> = {
  WAITING: "Onay bekliyor",
  REJECTED: "Reddedildi",
  RECEIVED: "Yeni",
  PREPARING: "Hazırlanıyor",
  READY: "Hazır",
  SERVED: "Servis edildi",
  CANCELLED: "İptal edildi",
};
export const itemStatusLabel: Record<ItemStatus, string> = {
  NEW: "Yeni",
  FIRED: "Hazırlanıyor",
  READY: "Hazır",
  SERVED: "Servis edildi",
  VOID: "İptal edildi",
};

const FORWARD: Partial<Record<ItemStatus, { to: ItemStep; label: string }>> = {
  NEW: { to: "FIRED", label: "Hazırlamaya başla" },
  FIRED: { to: "READY", label: "Hazır oldu" },
  READY: { to: "SERVED", label: "Servis edildi" },
};

export type Step = { kind: "accept"; label: string } | { kind: "move"; to: ItemStep; itemIds: string[]; label: string };

// The next thing to do for one item, if this role does it
export function nextItemStep(item: { id: string; status: ItemStatus }, role: Role): Step | null {
  const next = FORWARD[item.status];
  return next && canSetItemStatus(role, next.to) ? { kind: "move", itemIds: [item.id], ...next } : null;
}

// One button for a whole order: it moves the items that are furthest behind, and only those,
// so plates that are already ready are never pulled along.
export function nextOrderStep(order: StaffOrder, role: Role): Step | null {
  if (order.state === "WAITING") return canDecideOrders(role) ? { kind: "accept", label: "Onayla" } : null;
  for (const status of ["NEW", "FIRED", "READY"] as const) {
    const items = order.items.filter((item) => item.status === status);
    const next = FORWARD[status];
    if (items.length === 0 || !next) continue;
    return canSetItemStatus(role, next.to) ? { kind: "move", itemIds: items.map((item) => item.id), ...next } : null;
  }
  return null;
}
