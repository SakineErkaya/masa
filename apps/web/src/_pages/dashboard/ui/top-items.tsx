import { formatKurus } from "@repo/shared/money";
import type { SalesReport } from "@repo/shared/reporting";

// The best sellers by portions. One hue: the bars say "how many", not "which one" (the name does).
export function TopItems({ items }: { items: SalesReport["topItems"] }) {
  const most = items[0]?.quantity ?? 0;
  return (
    <article className="grid min-w-0 content-start gap-4 rounded-xl border bg-card p-4 motion-safe:animate-reveal">
      <h3 className="text-sm text-muted-foreground">En çok satanlar, son 30 gün</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Son 30 günde kapanan masa yok. Masalar kapandıkça burada sıralanır.</p>
      ) : (
        <ol className="grid gap-3">
          {items.map((item, place) => (
            <li key={item.menuItemId} className="grid grid-cols-[1.25rem_1fr_auto] items-baseline gap-x-2 gap-y-1.5">
              <span className="text-sm text-muted-foreground tabular-nums">{place + 1}</span>
              <span className="truncate font-medium">{item.name}</span>
              <span className="text-sm whitespace-nowrap tabular-nums">
                {item.quantity} porsiyon
                <span className="ml-3 text-muted-foreground">{formatKurus(item.revenueKurus)}</span>
              </span>
              {/* Rounded at the far end only, starting from the same line */}
              <span aria-hidden className="col-start-2 col-end-4 h-1.5 rounded-r-full bg-muted">
                <span
                  className="block h-full rounded-r-full bg-primary motion-safe:origin-left motion-safe:animate-reveal"
                  style={{ width: `${(item.quantity / most) * 100}%` }}
                />
              </span>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
