import type { GuestOrder } from "@repo/shared/ordering";
import { cn } from "@repo/ui/lib/utils";
import { ORDER_STATUS } from "../model/order-status";
import { ProgressRing } from "./progress-ring";
import styles from "./turntable.module.css";

// Stays in the dock for as long as this phone has an order at the table
export function OrderBar({ orders, onOpen }: { orders: GuestOrder[]; onOpen: () => void }) {
  const newest = orders[0];
  if (!newest) return null;
  const { title, progress } = ORDER_STATUS[newest.state];
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        styles.orderBar,
        "flex min-h-12 w-full items-center gap-3 rounded-full pr-4.5 pl-3 text-left text-base font-semibold",
        "outline-offset-3 transition-colors focus-visible:outline-3 focus-visible:outline-white",
        // The one moment worth looking up from the conversation for
        newest.state === "READY" ? "bg-white text-foreground" : "bg-black/22",
      )}
    >
      <ProgressRing progress={progress} thickness={4} className="size-7 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <span className="shrink-0 text-sm font-medium">{orders.length > 1 ? `${orders.length} sipariş` : "Ayrıntı"}</span>
    </button>
  );
}
