import { formatKurus } from "@repo/shared/money";
import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import type { ListLine } from "../model/guest-list";
import { Plate } from "./plate";
import { QuantityStepper } from "./quantity-stepper";

type ListSheetProps = {
  lines: ListLine[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onQuantityChange: (key: string, quantity: number) => void;
  onClear: () => void;
};

// There is no ordering from the phone yet, and this says so: the guest reads the list to the waiter
export function ListSheet({ lines, open, onOpenChange, onQuantityChange, onClear }: ListSheetProps) {
  const total = lines.reduce((sum, line) => sum + line.totalKurus, 0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} side="center">
      <SheetHeader
        title="Listem"
        description={
          lines.length > 0
            ? "Siparişinizi garsona bu listeden söyleyin. Liste yalnızca bu telefonda durur."
            : "Beğendiğiniz ürünleri ekleyin, siparişinizi garsona buradan söyleyin."
        }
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
                      <p className="mt-0.5 tabular-nums">{formatKurus(line.totalKurus)}</p>
                    )}
                  </div>
                  <QuantityStepper
                    name={line.name}
                    value={line.quantity}
                    min={0}
                    onChange={(quantity) => onQuantityChange(line.key, quantity)}
                  />
                </li>
              ))}
            </ul>
          </SheetBody>
          <SheetFooter className="flex-nowrap">
            <p className="text-base">
              Toplam <span className="ml-1 text-xl font-bold tabular-nums">{formatKurus(total)}</span>
            </p>
            <Button variant="outline" className="h-11 rounded-full px-4 text-base" onClick={onClear}>
              Listeyi boşalt
            </Button>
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
