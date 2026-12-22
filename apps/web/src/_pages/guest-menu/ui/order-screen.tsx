import { formatKurus } from "@repo/shared/money";
import type { GuestOrder } from "@repo/shared/ordering";
import { cn } from "@repo/ui/lib/utils";
import { useEffect, useRef } from "react";
import type { Dish } from "../model/dish";
import { ORDER_STATUS, ORDER_STEPS, orderedTotal } from "../model/order-status";
import type { Outcome } from "../model/use-table-orders";
import { JoinForm } from "./join-form";
import styles from "./order-screen.module.css";
import { Plate } from "./plate";
import { ProgressRing } from "./progress-ring";

type OrderScreenProps = {
  // Newest first
  orders: GuestOrder[];
  dishes: Dish[];
  ground: string;
  tableName: string | null;
  joinCode: string | null;
  canJoin: boolean;
  open: boolean;
  onClose: () => void;
  onJoin: (code: string) => Promise<Outcome>;
};

// Everything this phone has ordered, with the newest order on its little turntable
export function OrderScreen({ orders, dishes, ground, tableName, joinCode, canJoin, open, onClose, onJoin }: OrderScreenProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [newest, ...earlier] = orders;
  const hasOrders = newest !== undefined;

  // The browser's own modal: it traps the focus, closes on Escape and gives the focus back
  useEffect(() => {
    if (open && hasOrders) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open, hasOrders]);

  const imageOf = (menuItemId: string) => dishes.find((dish) => dish.id === menuItemId)?.image ?? null;

  return (
    <dialog ref={dialog} className={styles.screen} style={{ "--ground": ground }} aria-labelledby="order-title" onClose={onClose}>
      {newest && (
        <div className="mx-auto flex min-h-full max-w-130 flex-col px-5.5 pt-5">
          {tableName && <p className="text-right font-semibold">{tableName}</p>}
          <h2 id="order-title" aria-live="polite" className="mt-3 text-4xl leading-tight font-light tracking-tight text-balance">
            {ORDER_STATUS[newest.state].title}
          </h2>
          {ORDER_STATUS[newest.state].detail && <p className="mt-2 text-base">{ORDER_STATUS[newest.state].detail}</p>}

          <div className={styles.ring}>
            <ProgressRing progress={ORDER_STATUS[newest.state].progress} thickness={1.4} className="absolute inset-0 size-full" />
            <div className={styles.orbit}>
              {newest.items.slice(0, 6).map((item, place, shown) => (
                <div key={item.id} className={styles.orbitPlate} style={{ "--angle": `${(place * 360) / shown.length}deg` }}>
                  <Plate image={imageOf(item.menuItemId)} size="small" />
                </div>
              ))}
            </div>
          </div>
          <ol className="flex justify-center gap-5 text-base">
            {ORDER_STEPS.map((step) => {
              const isCurrent = step.state === newest.state;
              return (
                <li key={step.state} aria-current={isCurrent ? "step" : undefined} className={isCurrent ? "font-extrabold" : "opacity-80"}>
                  {step.label}
                </li>
              );
            })}
          </ol>

          {joinCode && (
            <section className="mt-7 flex items-center gap-4 rounded-2xl bg-black/22 px-4.5 py-3.5">
              <p className="min-w-0 flex-1 text-base leading-snug">
                <span className="font-bold">Masa kodu</span>
                <br />
                Arkadaşlarınız bu kodla onay beklemeden sipariş verir.
              </p>
              {/* Read digit by digit: "dokuz altı beş üç", not "dokuz bin altı yüz..." */}
              <p className="text-3xl font-bold tracking-[0.12em] tabular-nums" aria-label={joinCode.split("").join(" ")} role="img">
                {joinCode}
              </p>
            </section>
          )}
          {canJoin && (
            <section className="mt-7 rounded-2xl bg-popover p-4.5 text-popover-foreground">
              <JoinForm onJoin={onJoin} />
            </section>
          )}

          <OrderItems order={newest} imageOf={imageOf} />
          {earlier.map((order) => (
            <section key={order.id} className="mt-6">
              <h3 className="flex items-baseline justify-between gap-4 text-lg font-bold">
                Önceki sipariş
                <span className="text-right text-sm font-medium">{ORDER_STATUS[order.state].title}</span>
              </h3>
              <OrderItems order={order} imageOf={imageOf} />
            </section>
          ))}
          <p className="mt-2 flex items-baseline justify-between border-t-2 border-white pt-3.5 text-lg">
            {earlier.length > 0 ? "Verdiğiniz siparişler" : "Toplam"}
            <span className="text-xl font-bold tabular-nums">{formatKurus(orderedTotal(orders))}</span>
          </p>

          <div className="sticky bottom-0 mt-auto bg-(--ground) pt-4 pb-[calc(1.125rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-14 w-full rounded-full bg-white text-lg font-bold text-foreground outline-offset-3 focus-visible:outline-3 focus-visible:outline-white"
            >
              Menüye dön
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

function OrderItems({ order, imageOf }: { order: GuestOrder; imageOf: (menuItemId: string) => Dish["image"] }) {
  return (
    <ul className="mt-4 divide-y divide-white/22">
      {order.items.map((item) => (
        <li key={item.id} className="flex items-center gap-3 py-3 text-base leading-tight">
          <div className="w-12 shrink-0">
            <Plate image={imageOf(item.menuItemId)} size="small" soldOut={item.isCancelled} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={cn("font-bold wrap-break-word", item.isCancelled && "line-through")}>
              {item.quantity} × {item.name}
            </p>
            {item.choices.length > 0 && <p className="mt-0.5 text-sm">{item.choices.join(", ")}</p>}
            {item.note && <p className="mt-0.5 text-sm wrap-break-word">“{item.note}”</p>}
            {item.isCancelled && <p className="mt-0.5 text-sm">İptal edildi</p>}
          </div>
          {!item.isCancelled && (
            <p className="font-semibold tabular-nums">{formatKurus(item.unitPriceKurus * item.quantity)}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
