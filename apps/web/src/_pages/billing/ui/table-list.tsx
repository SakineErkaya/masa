import type { Bills } from "@repo/shared/billing";
import { formatKurus } from "@repo/shared/money";

// Open tables with what each still owes. A column on wide screens, a strip above the bill on tablets.
export function TableList({
  bills,
  currentId,
  onSelect,
}: {
  bills: Bills["bills"];
  currentId: string | undefined;
  onSelect: (checkId: string) => void;
}) {
  return (
    <nav aria-label="Açık masalar" className="min-w-0 2xl:rounded-xl 2xl:bg-muted 2xl:p-2.5">
      <h2 className="px-2.5 pb-2 text-sm font-semibold text-muted-foreground">Açık masalar · {bills.length}</h2>
      <ul className="flex gap-1.5 overflow-x-auto pb-1 2xl:grid 2xl:gap-1 2xl:overflow-visible 2xl:pb-0">
        {bills.map((bill) => {
          const paidShare = bill.totalKurus > 0 ? Math.min(100, (bill.paidKurus / bill.totalKurus) * 100) : 0;
          return (
            <li key={bill.checkId} className="shrink-0">
              <button
                type="button"
                aria-current={bill.checkId === currentId ? "true" : undefined}
                onClick={() => onSelect(bill.checkId)}
                className="grid w-40 grid-cols-[1fr_auto] items-baseline gap-x-2 gap-y-1 rounded-lg border bg-background px-2.5 py-2 text-left transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-[current=true]:border-primary aria-[current=true]:ring-1 aria-[current=true]:ring-primary 2xl:w-full 2xl:border-transparent 2xl:bg-transparent 2xl:hover:bg-background/60 2xl:aria-[current=true]:border-border 2xl:aria-[current=true]:bg-background 2xl:aria-[current=true]:ring-0"
              >
                <span className="truncate font-semibold">{bill.tableName}</span>
                <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
                  {formatKurus(bill.remainingKurus)}
                </span>
                <span aria-hidden className="col-span-2 h-0.75 overflow-hidden rounded-full bg-border">
                  <span
                    className="block h-full rounded-full bg-paid motion-safe:transition-[width] motion-safe:duration-500"
                    style={{ width: `${paidShare}%` }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
