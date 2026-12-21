import { formatKurus } from "@repo/shared/money";
import { PayButton } from "./pay-panel";

// Paid in full: close the table, or take the last payment back if it was a mistake
export function PaidScreen({
  tableName,
  payments,
  totalKurus,
  overpaidKurus,
  pending,
  onUndoLast,
  onClose,
}: {
  tableName: string;
  payments: number;
  totalKurus: number;
  // An item paid for and cancelled afterwards: that payment must be taken back first
  overpaidKurus: number;
  pending: boolean;
  onUndoLast: () => void;
  onClose: () => void;
}) {
  return (
    <div className="grid h-full content-center justify-items-center gap-2.5 py-10 text-center">
      <span
        aria-hidden
        className="grid size-16 place-items-center rounded-full bg-paid text-3xl font-extrabold text-white motion-safe:animate-pop"
      >
        ✓
      </span>
      <p className="text-2xl font-semibold">{tableName} ödendi</p>
      <p className="text-muted-foreground">
        {payments} ödeme · {formatKurus(totalKurus)}
      </p>
      {overpaidKurus > 0 && (
        <p className="max-w-xs text-sm font-medium text-attention">
          Ödenen bir ürün iptal edildi: {formatKurus(overpaidKurus)} fazla alındı. Kapatmadan önce o ödemeyi geri al.
        </p>
      )}
      <div className="mt-3 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          disabled={pending}
          onClick={onUndoLast}
          className="min-h-15 rounded-xl border px-5 font-semibold hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Son ödemeyi geri al
        </button>
        <PayButton tone="paid" disabled={pending || overpaidKurus > 0} onClick={onClose}>
          Masayı kapat
        </PayButton>
      </div>
    </div>
  );
}
