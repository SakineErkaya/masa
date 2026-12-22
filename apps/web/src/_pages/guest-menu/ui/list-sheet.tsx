import { formatKurus } from "@repo/shared/money";
import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { useState } from "react";
import type { ListLine } from "../model/guest-list";
import type { Outcome } from "../model/use-table-orders";
import { JoinForm } from "./join-form";
import { LineNote } from "./line-note";
import { Plate } from "./plate";
import { QuantityStepper } from "./quantity-stepper";

type ListSheetProps = {
  lines: ListLine[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onQuantityChange: (key: string, quantity: number) => void;
  onNoteChange: (key: string, note: string) => void;
  onClear: () => void;
  // null: no table is known (menu opened without its QR), so the list is read to the waiter
  ordering: {
    isAdmitted: boolean;
    canJoin: boolean;
    // Why the list can't go as it stands; null: it can
    blocked: string | null;
    onSend: (totalKurus: number) => Promise<Outcome>;
    onJoin: (code: string) => Promise<Outcome>;
  } | null;
};

function describe(isEmpty: boolean, ordering: ListSheetProps["ordering"]) {
  if (!ordering) {
    return isEmpty
      ? "Beğendiğiniz ürünleri ekleyin, siparişinizi garsona buradan söyleyin."
      : "Siparişinizi garsona bu listeden söyleyin. Telefondan sipariş için masanızdaki QR kodu okutun.";
  }
  if (isEmpty) return "Beğendiğiniz ürünleri ekleyin, siparişinizi buradan gönderin.";
  return ordering.isAdmitted
    ? "Siparişiniz doğrudan mutfağa gider."
    : "Masanın ilk siparişini garson onaylar, sonrakiler doğrudan mutfağa gider.";
}

export function ListSheet({ lines, open, onOpenChange, onQuantityChange, onNoteChange, onClear, ordering }: ListSheetProps) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send(totalKurus: number) {
    if (!ordering) return;
    setSending(true);
    setError("");
    const outcome = await ordering.onSend(totalKurus);
    setSending(false);
    if (!outcome.ok) setError(outcome.message);
  }

  const total = lines.reduce((sum, line) => sum + line.totalKurus, 0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} side="center">
      <SheetHeader
        title="Listem"
        description={describe(lines.length === 0, ordering)}
      />
      {lines.length > 0 ? (
        <>
          <SheetBody className="py-2">
            <ul className="divide-y">
              {lines.map((line) => (
                <li key={line.key} className="flex items-center gap-3 py-3">
                  <div className="w-13 shrink-0">
                    <Plate image={line.dish?.image ?? null} size="small" soldOut={line.problem !== null} />
                  </div>
                  <div className="min-w-0 flex-1 text-base leading-tight">
                    <p className="font-bold wrap-break-word">{line.name}</p>
                    {line.choices.length > 0 && <p className="mt-0.5 text-sm">{line.choices.join(", ")}</p>}
                    {line.problem ? (
                      <p className="mt-0.5 text-sm font-semibold text-destructive">{line.problem}</p>
                    ) : (
                      <>
                        <p className="mt-0.5 tabular-nums">{formatKurus(line.totalKurus)}</p>
                        <LineNote dishName={line.name} note={line.note} onSave={(note) => onNoteChange(line.key, note)} />
                      </>
                    )}
                  </div>
                  <QuantityStepper
                    name={line.name}
                    value={line.quantity}
                    min={0}
                    onChange={(quantity) => {
                      setError("");
                      onQuantityChange(line.key, quantity);
                    }}
                  />
                </li>
              ))}
            </ul>
            {ordering?.canJoin && (
              <div className="border-t py-4">
                <JoinForm onJoin={ordering.onJoin} />
              </div>
            )}
          </SheetBody>
          <SheetFooter className="gap-y-2.5">
            <p className="text-base">
              Toplam <span className="ml-1 text-xl font-bold tabular-nums">{formatKurus(total)}</span>
            </p>
            <Button variant="ghost" className="h-11 rounded-full px-4 text-base" disabled={sending} onClick={onClear}>
              Listeyi boşalt
            </Button>
            {ordering && (
              <>
                <p role="alert" className="w-full text-sm font-semibold text-destructive empty:hidden">
                  {ordering.blocked ?? error}
                </p>
                <Button
                  className="h-13 w-full rounded-full text-lg font-bold"
                  disabled={sending || ordering.blocked !== null}
                  onClick={() => send(total)}
                >
                  {sending ? "Gönderiliyor" : "Siparişi gönder"}
                </Button>
              </>
            )}
          </SheetFooter>
        </>
      ) : (
        <SheetBody className="flex-none">
          <Button className="h-12 w-full rounded-full text-base font-bold" onClick={() => onOpenChange(false)}>
            Menüye dön
          </Button>
        </SheetBody>
      )}
    </Sheet>
  );
}
