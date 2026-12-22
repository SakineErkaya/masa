import type { GuestClosed } from "@repo/shared/ordering";
import { useEffect, useRef } from "react";
import type { Dish } from "../model/dish";
import styles from "./order-screen.module.css";
import { Plate } from "./plate";
import { ProgressRing } from "./progress-ring";

type ClosedScreenProps = {
  closed: GuestClosed | null;
  dishes: Dish[];
  ground: string;
  tableName: string | null;
  open: boolean;
  onClose: () => void;
};

// "2 Mercimek çorbası ve 1 Izgara köfte"
const listFormat = new Intl.ListFormat("tr", { type: "conjunction" });

// The end of the sitting: the order screen's turntable, full, with what this phone ordered.
// No prices: the table may have paid in any split.
export function ClosedScreen({ closed, dishes, ground, tableName, open, onClose }: ClosedScreenProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const shown = open && closed !== null;

  useEffect(() => {
    if (shown) dialog.current?.showModal();
    else dialog.current?.close();
  }, [shown]);

  const items = closed?.items ?? [];
  const imageOf = (menuItemId: string) => dishes.find((dish) => dish.id === menuItemId)?.image ?? null;

  return (
    <dialog ref={dialog} className={styles.screen} style={{ "--ground": ground }} aria-labelledby="closed-title" onClose={onClose}>
      {closed && (
        <div className="mx-auto flex min-h-full max-w-130 flex-col px-5.5 pt-5">
          {tableName && <p className="text-right font-semibold">{tableName}</p>}
          <h2 id="closed-title" className="mt-3 text-4xl leading-tight font-light tracking-tight text-balance">
            Hesabınız kapandı
          </h2>
          <p className="mt-2 text-base">Afiyet olsun, yine bekleriz.</p>

          {items.length > 0 && (
            <>
              <div className={styles.ring}>
                <ProgressRing progress={100} thickness={1.4} className="absolute inset-0 size-full" />
                <div className={styles.orbit}>
                  {items.slice(0, 6).map((item, place, all) => (
                    <div key={item.menuItemId} className={styles.orbitPlate} style={{ "--angle": `${(place * 360) / all.length}deg` }}>
                      <Plate image={imageOf(item.menuItemId)} size="small" />
                    </div>
                  ))}
                </div>
              </div>
              <p className="text-center text-base text-balance">
                Bu telefondan: {listFormat.format(items.map((item) => `${item.quantity} ${item.name}`))}
              </p>
            </>
          )}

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
