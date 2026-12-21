import { formatKurus, formatKurusPlain } from "@repo/shared/money";
import { likelyNotes } from "../model/payment";
import { ChoiceChip } from "./choice-chip";
import { Keypad } from "./keypad";
import { Amount, Display, PayButton } from "./pay-panel";

// Cash: how much was handed over, and the change to give back
export function CashStep({
  amountKurus,
  tendered,
  pending,
  onTendered,
  onBack,
  onTake,
}: {
  amountKurus: number;
  // Typed kuruş digits; empty means "the exact sum"
  tendered: string;
  pending: boolean;
  onTendered: (value: string) => void;
  onBack: () => void;
  onTake: (tenderedKurus: number) => void;
}) {
  const handed = tendered ? Number(tendered) : amountKurus;
  const change = handed - amountKurus;
  return (
    <>
      <Display label={`Alınan nakit · tahsil edilecek ${formatKurus(amountKurus)}`} tone="cash">
        <Amount kurus={handed} />
        <span className={`text-xl font-extrabold ${change < 0 ? "text-destructive" : "text-paid"}`} aria-live="polite">
          {change < 0 ? `${formatKurus(-change)} eksik` : `Para üstü ${formatKurus(change)}`}
        </span>
      </Display>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Alınan para">
        {likelyNotes(amountKurus).map((note) => (
          <ChoiceChip key={note} pressed={handed === note} onClick={() => onTendered(note === amountKurus ? "" : String(note))}>
            {note === amountKurus ? "Tam" : formatKurusPlain(note).replace(/,00$/, "")}
          </ChoiceChip>
        ))}
      </div>
      <Keypad value={tendered} onChange={onTendered} />

      <div className="mt-auto grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-15 rounded-xl border font-semibold hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Geri
        </button>
        <PayButton tone="cash" disabled={change < 0 || pending} onClick={() => onTake(handed)}>
          Tahsil et
        </PayButton>
      </div>
    </>
  );
}
