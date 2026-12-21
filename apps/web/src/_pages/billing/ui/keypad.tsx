import { pressKey } from "../model/payment";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "00", "0", "⌫"];

// Digits in kuruş: 2, 5, 0, 0 is 25,00 ₺. Big keys for a finger on a tablet.
export function Keypad({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          aria-label={key === "⌫" ? "Sil" : key}
          onClick={() => onChange(pressKey(value, key))}
          className="min-h-12 rounded-lg bg-muted text-xl font-semibold tabular-nums active:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {key}
        </button>
      ))}
    </div>
  );
}
