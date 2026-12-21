import { formatKurus } from "@repo/shared/money";
import type { ReactNode } from "react";
import type { Draft } from "../model/payment";
import { ChoiceChip } from "./choice-chip";
import { Keypad } from "./keypad";

const SPLITS = [2, 3, 4];

// This payment: what it is, how big, and how it is paid
export function PayPanel({
  draft,
  remainingKurus,
  picked,
  typed,
  pending,
  onClearPicked,
  onAll,
  onSplit,
  onType,
  onTyped,
  onCash,
  onCard,
}: {
  draft: Draft;
  remainingKurus: number;
  // What the picked squares are, grouped: "½ Köfte 147,50 ₺"
  picked: { key: string; label: string; amountKurus: number }[];
  typed: string | null;
  pending: boolean;
  onClearPicked: () => void;
  onAll: () => void;
  onSplit: (people: number) => void;
  onType: () => void;
  onTyped: (value: string) => void;
  onCash: () => void;
  onCard: () => void;
}) {
  const after = remainingKurus - draft.amountKurus;
  const canPay = draft.amountKurus > 0 && !pending;
  return (
    <>
      <Display label={labelOf(draft)} amountKurus={draft.amountKurus}>
        <span className="text-sm text-muted-foreground">
          {after > 0 ? `Sonra kalan ${formatKurus(after)}` : "Masanın hesabı kapanır"}
        </span>
      </Display>

      {draft.kind === "items" ? (
        <div className="grid gap-1.5 rounded-xl border px-3.5 py-3">
          {picked.map((row) => (
            <div key={row.key} className="flex justify-between gap-3">
              <span>{row.label}</span>
              <span className="font-semibold tabular-nums">{formatKurus(row.amountKurus)}</span>
            </div>
          ))}
          {draft.allocations.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Seçilenler masanın kalanından fazla: kalan tutar olarak alınır.
            </p>
          )}
          <button
            type="button"
            onClick={onClearPicked}
            className="justify-self-start text-sm text-muted-foreground underline underline-offset-3"
          >
            Seçimi temizle
          </button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Ödeyenin ürünlerine dokun ya da kalanı böl.</p>
      )}

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Nasıl ödeniyor">
        <ChoiceChip pressed={draft.kind === "all"} onClick={onAll}>
          Tamamı
        </ChoiceChip>
        {SPLITS.map((people) => (
          <ChoiceChip
            key={people}
            pressed={draft.kind === "share" && draft.plan.shares.length === people}
            onClick={() => onSplit(people)}
          >
            ÷ {people}
          </ChoiceChip>
        ))}
        <ChoiceChip pressed={draft.kind === "typed"} onClick={onType}>
          Tutar yaz
        </ChoiceChip>
      </div>

      {draft.kind === "share" && (
        <ol className="flex flex-wrap gap-1.5" aria-label="Eşit paylar">
          {draft.plan.shares.map((share, i) => {
            const state = i < draft.plan.done ? "done" : i === draft.plan.done ? "next" : "later";
            return (
              <li
                // Shares change when the bill does; position is what identifies them
                key={i}
                data-state={state}
                className="rounded-lg border px-2.5 py-1.5 text-sm font-semibold tabular-nums data-[state=done]:border-transparent data-[state=done]:bg-paid-tint data-[state=done]:text-paid data-[state=next]:border-primary data-[state=next]:ring-1 data-[state=next]:ring-primary"
              >
                {state === "done" && "✓ "}
                {formatKurus(share)}
              </li>
            );
          })}
        </ol>
      )}
      {draft.kind === "typed" && <Keypad value={typed ?? ""} onChange={onTyped} />}

      <div className="mt-auto grid grid-cols-2 gap-2.5">
        <PayButton tone="cash" disabled={!canPay} onClick={onCash}>
          Nakit
        </PayButton>
        <PayButton tone="card" disabled={!canPay} onClick={onCard}>
          Kart
        </PayButton>
      </div>
    </>
  );
}

function labelOf(draft: Draft): string {
  switch (draft.kind) {
    case "items":
      return `Seçilen ${draft.count} ürün`;
    case "typed":
      return "Yazılan tutar";
    case "share":
      return `${draft.plan.done + 1}. pay / ${draft.plan.shares.length}`;
    case "all":
      return "Kalanın tamamı";
  }
}

// The big number: always what this payment takes
export function Display({
  label,
  amountKurus,
  tone = "plain",
  children,
}: {
  label: string;
  amountKurus?: number;
  tone?: "plain" | "cash";
  children?: ReactNode;
}) {
  return (
    <div
      className={`grid justify-items-end gap-0.5 rounded-xl px-4 py-3.5 ${tone === "cash" ? "bg-pay-cash-tint" : "bg-muted"}`}
    >
      <span className={`text-sm ${tone === "cash" ? "font-semibold text-pay-cash" : "text-muted-foreground"}`}>{label}</span>
      {amountKurus !== undefined && <Amount kurus={amountKurus} />}
      {children}
    </div>
  );
}

export const Amount = ({ kurus }: { kurus: number }) => (
  <span className="text-4xl leading-tight font-extrabold tracking-tight tabular-nums">{formatKurus(kurus)}</span>
);

export function PayButton({
  tone,
  disabled,
  onClick,
  children,
}: {
  tone: "cash" | "card" | "paid";
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const color = { cash: "bg-pay-cash", card: "bg-pay-card", paid: "bg-paid px-7" }[tone];
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-15 rounded-xl text-xl font-extrabold text-white transition-[filter,transform] duration-150 enabled:hover:brightness-110 enabled:active:scale-98 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-35 ${color}`}
    >
      {children}
    </button>
  );
}
