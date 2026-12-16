import type { OrderState } from "@repo/shared/ordering";
import { cn } from "@repo/ui/lib/utils";
import { stateLabel } from "../model/order-steps";

// Filled only where someone has to act now: approve, or carry plates. The rest stays quiet.
const tone: Partial<Record<OrderState, string>> = {
  WAITING: "border-transparent bg-ticket-soon text-ticket-soon-foreground",
  READY: "border-transparent bg-primary text-primary-foreground",
  SERVED: "text-muted-foreground",
  CANCELLED: "text-muted-foreground",
};

export function StateBadge({ state }: { state: OrderState }) {
  return (
    <span className={cn("inline-block rounded-full border px-2.5 py-0.5 text-sm font-medium whitespace-nowrap", tone[state])}>
      {stateLabel[state]}
    </span>
  );
}
