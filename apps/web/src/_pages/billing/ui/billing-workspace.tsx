"use client";

import type { Bill, Bills } from "@repo/shared/billing";
import { useBilling } from "../model/use-billing";
import { BillDesk } from "./bill-desk";
import { TableList } from "./table-list";

// Open tables beside (or above) the bill of the one picked
export function BillingWorkspace({ initial }: { initial: { bills: Bills["bills"]; bill: Bill | null } }) {
  const { bills, bill, isStale, pending, error, change, dismissChange, select, pay, undo, close } = useBilling(initial);
  return (
    <div className="grid gap-6 2xl:grid-cols-[13rem_minmax(0,1fr)]">
      <TableList bills={bills} currentId={bill?.checkId} onSelect={(checkId) => void select(checkId)} />
      <div className="grid min-w-0 content-start gap-4">
        {(isStale || error) && (
          <p role="alert" className="rounded-lg border border-destructive px-4 py-3 text-sm font-medium text-destructive">
            {error ?? "Bağlantı yok, hesap güncel olmayabilir. Yeniden deneniyor."}
          </p>
        )}
        {bill ? (
          <BillDesk
            key={bill.checkId}
            bill={bill}
            pending={pending}
            change={change}
            onDismissChange={dismissChange}
            onPay={pay}
            onUndo={undo}
            onClose={() => void close()}
          />
        ) : (
          <p className="rounded-xl border border-dashed px-6 py-12 text-center text-muted-foreground">
            Açık masa yok. Bir masa sipariş verip onaylandığında hesabı burada görünür.
          </p>
        )}
      </div>
    </div>
  );
}
