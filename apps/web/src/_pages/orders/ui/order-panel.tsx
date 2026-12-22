import type { Role } from "@repo/shared/auth";
import { formatKurus } from "@repo/shared/money";
import { canDecideOrders, canSetItemStatus, type StaffOrder } from "@repo/shared/ordering";
import { Button } from "@repo/ui/components/button";
import { SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { cn } from "@repo/ui/lib/utils";
import { formatMinutes, minutesBetween } from "../model/order-list";
import { itemStatusLabel, nextItemStep, nextOrderStep, type Step } from "../model/order-steps";
import { ConfirmButton } from "./confirm-button";
import { StateBadge } from "./state-badge";

type OrderPanelProps = {
  order: StaffOrder;
  now: string;
  role: Role;
  pending: boolean;
  error?: string;
  onStep: (order: StaffOrder, step: Step) => void;
  onReject: (order: StaffOrder) => void;
};

// One order in full. Plates don't always leave the kitchen together, so each item also moves alone.
export function OrderPanel({ order, now, role, pending, error, onStep, onReject }: OrderPanelProps) {
  const step = nextOrderStep(order, role);
  const isWaiting = order.state === "WAITING";
  const isSingle = order.items.length === 1;
  return (
    <>
      <SheetHeader title={order.tableName} description={`Bekleme: ${formatMinutes(minutesBetween(order.createdAt, now))}`}>
        <div className="mt-1">
          <StateBadge state={order.state} />
        </div>
      </SheetHeader>
      <SheetBody className="grid content-start gap-4">
        {isWaiting && (
          <p className="rounded-lg bg-muted px-4 py-3 text-sm">
            Masada gerçekten misafir var mı, bak. Onaylayınca masa açılır; bu telefonun sonraki siparişleri onay beklemez.
          </p>
        )}
        <ul className="divide-y divide-border/60">
          {order.items.map((item) => {
            const itemStep = nextItemStep(item, role);
            const canVoid = ["NEW", "FIRED", "READY"].includes(item.status) && canSetItemStatus(role, "VOID");
            return (
              <li key={item.id} className="grid gap-1 py-3">
                <div className="flex items-baseline justify-between gap-4">
                  <p className={cn("text-base font-semibold", item.isCancelled && "text-muted-foreground line-through")}>
                    {item.quantity} × {item.name}
                  </p>
                  <p className={cn("tabular-nums", item.isCancelled && "text-muted-foreground line-through")}>
                    {formatKurus(item.unitPriceKurus * item.quantity)}
                  </p>
                </div>
                {item.choices.length > 0 && <p className="text-sm">{item.choices.join(", ")}</p>}
                {item.note && <p className="text-sm font-semibold wrap-break-word">Not: {item.note}</p>}
                {!isWaiting && (
                  <div className="flex min-h-8 flex-wrap items-center gap-2">
                    <span className="mr-auto text-sm text-muted-foreground">{itemStatusLabel[item.status]}</span>
                    {canVoid && (
                      <ConfirmButton
                        label="İptal et"
                        confirmLabel="Evet, iptal et"
                        disabled={pending}
                        onConfirm={() => onStep(order, { kind: "move", to: "VOID", itemIds: [item.id], label: "İptal et" })}
                      />
                    )}
                    {/* With one item the button below already does this */}
                    {itemStep && !isSingle && (
                      <Button variant="outline" disabled={pending} onClick={() => onStep(order, itemStep)}>
                        {itemStep.label}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="flex items-baseline justify-between border-t pt-3">
          Toplam <span className="text-lg font-semibold tabular-nums">{formatKurus(order.totalKurus)}</span>
        </p>
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
      </SheetBody>
      {step && (
        <SheetFooter>
          {isWaiting && canDecideOrders(role) && (
            <ConfirmButton label="Reddet" confirmLabel="Evet, reddet" disabled={pending} onConfirm={() => onReject(order)} />
          )}
          <Button size="lg" className="ml-auto px-5" disabled={pending} onClick={() => onStep(order, step)}>
            {step.label}
          </Button>
        </SheetFooter>
      )}
    </>
  );
}
