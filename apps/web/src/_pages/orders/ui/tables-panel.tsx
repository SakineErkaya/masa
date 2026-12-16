import type { Tables } from "@repo/shared/floor";
import type { Check } from "@repo/shared/ordering";
import { Button } from "@repo/ui/components/button";
import { SheetBody, SheetHeader } from "@repo/ui/components/sheet";
import { formatMinutes, minutesBetween } from "../model/order-list";
import { ConfirmButton } from "./confirm-button";

type TablesPanelProps = {
  tables: Tables["tables"];
  checks: Check[];
  now: string;
  canOpen: boolean;
  canClose: boolean;
  pending: boolean;
  error?: string;
  onOpen: (tableId: string) => void;
  onClose: (checkId: string) => void;
};

// Open a table while seating guests and read them the code: then no order waits for approval
export function TablesPanel({ tables, checks, now, canOpen, canClose, pending, error, onOpen, onClose }: TablesPanelProps) {
  return (
    <>
      <SheetHeader title="Masalar" description="Masayı açınca çıkan kodu misafire söyle, siparişleri onay beklemez." />
      <SheetBody className="py-2">
        {error && (
          <p role="alert" className="py-2 text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        {tables.length === 0 && <p className="py-6 text-center text-muted-foreground">Henüz masa yok.</p>}
        <ul className="divide-y divide-border/60">
          {tables.map((table) => {
            const check = checks.find(({ tableId }) => tableId === table.id);
            return (
              <li key={table.id} className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <div className="mr-auto">
                  <p className="font-semibold">{table.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {check ? `Açık, ${formatMinutes(minutesBetween(check.openedAt, now)).toLocaleLowerCase("tr")}` : "Boş"}
                  </p>
                </div>
                {check && (
                  <p className="text-right">
                    <span className="sr-only">Masa kodu </span>
                    <span className="text-xl font-semibold tracking-[0.1em] tabular-nums">{check.joinCode}</span>
                  </p>
                )}
                {check && canClose && (
                  <ConfirmButton label="Kapat" confirmLabel="Evet, kapat" disabled={pending} onConfirm={() => onClose(check.id)} />
                )}
                {!check && canOpen && (
                  <Button variant="outline" disabled={pending} aria-label={`${table.name}, aç`} onClick={() => onOpen(table.id)}>
                    Aç
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </SheetBody>
    </>
  );
}
