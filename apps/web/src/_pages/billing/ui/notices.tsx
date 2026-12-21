import { formatKurus } from "@repo/shared/money";
import type { BillChange } from "../model/bill-change";

// "Kart · 385,00 ₺ alındı · Geri al": above the pay buttons, where the cashier's eyes are
export function PaymentToast({
  method,
  amountKurus,
  changeKurus,
  pending,
  onUndo,
}: {
  method: "CASH" | "CARD";
  amountKurus: number;
  changeKurus: number | null;
  pending: boolean;
  onUndo: () => void;
}) {
  return (
    <div
      role="status"
      className={`absolute right-4 bottom-24 z-20 flex w-[min(21rem,calc(100%-2rem))] items-center justify-between gap-4 rounded-xl px-4 py-3 text-white shadow-lg motion-safe:animate-drop ${method === "CASH" ? "bg-pay-cash" : "bg-pay-card"}`}
    >
      <span>
        <b>
          {method === "CASH" ? "Nakit" : "Kart"} · {formatKurus(amountKurus)}
        </b>{" "}
        alındı
        {changeKurus ? ` · para üstü ${formatKurus(changeKurus)}` : ""}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={onUndo}
        className="font-extrabold whitespace-nowrap underline underline-offset-3 focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none"
      >
        Geri al
      </button>
    </div>
  );
}

// Someone else changed the bill (a new order, a payment undone at another desk)
export function ChangeNotice({ change, onDismiss }: { change: BillChange; onDismiss: () => void }) {
  const what = change.added.length > 0 ? `yeni sipariş verdi: ${change.added.join(", ")}` : "hesabı değişti";
  return (
    <div
      role="status"
      className="sticky bottom-4 z-20 mt-4 grid max-w-[35rem] grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 rounded-lg border border-l-4 border-l-attention bg-background py-3 pr-3.5 pl-4 shadow-lg motion-safe:animate-drop"
    >
      <strong className="text-attention">Hesap değişti</strong>
      <span className="col-start-1">
        {change.tableName} {what}. Kalan {formatKurus(change.beforeKurus)} →{" "}
        <b className="tabular-nums">{formatKurus(change.afterKurus)}</b>. Seçimin korundu.
      </span>
      <button
        type="button"
        onClick={onDismiss}
        className="col-start-2 row-span-2 row-start-1 font-semibold whitespace-nowrap underline underline-offset-3"
      >
        Tamam
      </button>
    </div>
  );
}
