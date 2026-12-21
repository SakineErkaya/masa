import { formatKurus } from "@repo/shared/money";
import { canShare, partLabel, type BillLine, type Portion } from "../model/portions";

const SHARE_OPTIONS = [2, 3, 4];

// The bill's lines. Tap a line: this guest had all of what is left of it. Tap a square: one
// portion. "Paylaş": one portion is shared by 2–4 people, its parts stay on the line.
export function BillLines({
  lines,
  portions,
  picked,
  sharing,
  canPay,
  freshIds,
  onToggleLine,
  onTogglePortion,
  onSharing,
  onShare,
}: {
  lines: readonly BillLine[];
  portions: ReadonlyMap<string, Portion[]>;
  picked: ReadonlySet<string>;
  sharing: string | null;
  canPay: boolean;
  // Lines that arrived while the cashier was on this bill
  freshIds: ReadonlySet<string>;
  onToggleLine: (lineId: string) => void;
  onTogglePortion: (portionId: string) => void;
  onSharing: (lineId: string | null) => void;
  onShare: (lineId: string, parts: number) => void;
}) {
  return (
    <ul className="border-t">
      {lines.map((line) => {
        const squares = portions.get(line.id) ?? [];
        const open = squares.filter((p) => !p.paid);
        const pickedHere = open.some((p) => picked.has(p.id));
        const isPaid = line.voided || open.length === 0;
        const label = `${line.quantity} ${line.name}`;
        return (
          <li
            key={line.id}
            data-picked={pickedHere || undefined}
            className={`group/line grid grid-cols-[minmax(0,1fr)_4rem_auto] items-center border-b transition-colors has-[>button:enabled:hover]:bg-muted/70 data-picked:bg-accent data-picked:has-[>button:enabled:hover]:bg-accent data-picked:shadow-[inset_4px_0_0_var(--color-primary)] xl:grid-cols-[minmax(0,1fr)_auto_4.5rem_7rem] ${freshIds.has(line.id) ? "motion-safe:animate-line-arrive" : ""}`}
          >
            <button
              type="button"
              disabled={isPaid || !canPay}
              aria-pressed={pickedHere}
              aria-label={`${label}${isPaid ? ", ödendi" : ""}`}
              onClick={() => onToggleLine(line.id)}
              className="grid min-h-15 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-2.5 py-3 text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className="font-semibold text-muted-foreground tabular-nums">{line.quantity}×</span>
              <span className={`min-w-0 text-[1.0625rem] font-semibold break-words ${isPaid ? "text-muted-foreground line-through decoration-1" : ""}`}>
                {line.name}
                {line.choices.length > 0 && (
                  <span className="block text-[0.8125rem] font-medium text-muted-foreground no-underline">
                    {line.choices.join(", ")}
                  </span>
                )}
              </span>
              {line.voided ? (
                <Badge className="bg-muted text-muted-foreground">İptal</Badge>
              ) : (
                isPaid && <Badge className="bg-paid-tint text-paid">Ödendi</Badge>
              )}
            </button>

            {/* Under the name until the screen is wide enough for a column of their own */}
            {squares.length > 1 && (
              <span className="col-start-1 row-start-2 flex flex-wrap gap-1.5 pb-2.5 pl-[3.25rem] xl:col-start-auto xl:row-start-auto xl:max-w-48 xl:py-1.5 xl:pl-0">
                {squares.map((p) => (
                  <Square key={p.id} portion={p} name={line.name} picked={picked.has(p.id)} disabled={!canPay} onToggle={onTogglePortion} />
                ))}
              </span>
            )}

            <span className="flex justify-center xl:col-start-3">
              {canPay && canShare(squares) && (
                <button
                  type="button"
                  aria-expanded={sharing === line.id}
                  onClick={() => onSharing(sharing === line.id ? null : line.id)}
                  className="rounded-lg px-2 py-1.5 text-[0.8125rem] font-semibold text-muted-foreground opacity-0 transition-opacity group-hover/line:opacity-100 group-data-picked/line:opacity-100 hover:bg-background hover:text-primary hover:ring-1 hover:ring-border focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-expanded:bg-background aria-expanded:text-primary aria-expanded:opacity-100 aria-expanded:ring-1 aria-expanded:ring-border"
                >
                  Paylaş
                </button>
              )}
            </span>

            <span
              className={`pr-3 text-right font-semibold whitespace-nowrap tabular-nums xl:col-start-4 ${isPaid ? "text-muted-foreground" : ""}`}
            >
              {formatKurus(line.voided ? 0 : line.totalKurus)}
            </span>

            {sharing === line.id && (
              <div className="col-span-full flex flex-wrap items-center gap-2 px-3 pt-1 pb-3 sm:pl-14">
                <span className="mr-1 font-semibold">Bir porsiyonu kaç kişi paylaşıyor?</span>
                {SHARE_OPTIONS.map((parts) => (
                  <button
                    key={parts}
                    type="button"
                    onClick={() => onShare(line.id, parts)}
                    className="rounded-full border bg-background px-3.5 py-2 font-semibold hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {parts} kişi
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onSharing(null)}
                  className="text-sm text-muted-foreground underline underline-offset-3"
                >
                  Vazgeç
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Empty = open, aubergine = in this payment, green ✓ = paid; dashed = one part of a shared portion
function Square({
  portion,
  name,
  picked,
  disabled,
  onToggle,
}: {
  portion: Portion;
  name: string;
  picked: boolean;
  disabled: boolean;
  onToggle: (id: string) => void;
}) {
  const part = portion.parts > 1 ? partLabel(portion.parts) : "";
  const state = portion.paid ? "paid" : picked ? "picked" : "open";
  return (
    <button
      type="button"
      disabled={portion.paid || disabled}
      aria-pressed={picked}
      aria-label={`${part || "1"} ${name}${portion.paid ? ", ödendi" : ""}`}
      data-state={state}
      onClick={() => onToggle(portion.id)}
      className={`grid size-8 place-items-center rounded-lg border-[1.5px] border-input/50 bg-background text-[0.8125rem] font-semibold text-muted-foreground transition-[background-color,border-color,transform] duration-150 enabled:hover:border-primary enabled:active:scale-92 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-[state=paid]:border-paid data-[state=paid]:bg-paid data-[state=paid]:text-white data-[state=picked]:border-primary data-[state=picked]:bg-primary data-[state=picked]:text-primary-foreground ${part && state === "open" ? "border-dashed" : ""}`}
    >
      {portion.paid ? "✓" : part}
    </button>
  );
}

function Badge({ className, children }: { className: string; children: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${className}`}>{children}</span>;
}
