import { MAX_ORDER_LINES, type GuestOrder, type OrderState } from "@repo/shared/ordering";
import type { ListLine } from "./guest-list";

type StatusText = {
  title: string;
  detail: string | null;
  // How much of the ring is drawn, 0 to 100
  progress: number;
};

export const ORDER_STATUS: Record<OrderState, StatusText> = {
  WAITING: {
    title: "Garson onayı bekleniyor",
    detail: "İlk siparişi garson onaylar, sonrakiler doğrudan mutfağa gider.",
    progress: 4,
  },
  RECEIVED: { title: "Siparişiniz alındı", detail: null, progress: 15 },
  PREPARING: { title: "Siparişiniz hazırlanıyor", detail: null, progress: 60 },
  READY: { title: "Siparişiniz hazır", detail: "Birazdan masanızda.", progress: 100 },
  SERVED: { title: "Afiyet olsun", detail: null, progress: 100 },
  REJECTED: {
    title: "Sipariş onaylanmadı",
    detail: "Garsonunuza danışın ya da menüden yeniden sipariş verin.",
    progress: 0,
  },
  CANCELLED: { title: "Sipariş iptal edildi", detail: "Ayrıntı için garsonunuza danışın.", progress: 0 },
};

// The steps a guest can follow; the other states have no place among them
export const ORDER_STEPS = [
  { state: "RECEIVED", label: "Alındı" },
  { state: "PREPARING", label: "Hazırlanıyor" },
  { state: "READY", label: "Hazır" },
] as const satisfies { state: OrderState; label: string }[];

// Worth asking the API about: something may still change
export const isLive = (order: GuestOrder) => !["SERVED", "REJECTED", "CANCELLED"].includes(order.state);

// What this phone has ordered in this sitting; a refused order is never paid
export const orderedTotal = (orders: readonly GuestOrder[]) =>
  orders.reduce((sum, order) => (order.state === "REJECTED" ? sum : sum + order.totalKurus), 0);

// Why the list can't be sent as it stands, in the guest's words; null: it can
export function whyNotSendable(lines: readonly ListLine[], orders: readonly GuestOrder[]): string | null {
  if (orders.some((order) => order.state === "WAITING")) return "Önceki siparişiniz garson onayı bekliyor.";
  if (lines.some((line) => line.problem)) return "Göndermek için kırmızı yazılı ürünleri listeden çıkarın.";
  if (lines.length > MAX_ORDER_LINES) return `Bir siparişte en fazla ${MAX_ORDER_LINES} farklı ürün olabilir.`;
  return null;
}
