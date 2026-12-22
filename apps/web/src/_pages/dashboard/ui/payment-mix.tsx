import type { PaymentMethod } from "@repo/shared/billing";
import { formatKurus } from "@repo/shared/money";
import type { SalesReport } from "@repo/shared/reporting";
import { wholeShares } from "../model/sales";

// The cash desk's colors: card is blue and cash is amber everywhere in the panel
const METHOD: Record<PaymentMethod, { label: string; color: string }> = {
  CARD: { label: "Kart", color: "bg-pay-card" },
  CASH: { label: "Nakit", color: "bg-pay-cash" },
};

// How the money came in. One bar split by method, every part named beside it, so the color
// never has to be told apart on its own.
export function PaymentMix({ methods }: { methods: SalesReport["paymentMethods"] }) {
  const total = methods.reduce((sum, method) => sum + method.amountKurus, 0);
  const shares = wholeShares(methods.map((method) => method.amountKurus));
  return (
    <article className="grid min-w-0 content-start gap-4 rounded-xl border bg-card p-4 motion-safe:animate-reveal">
      <div className="grid gap-1">
        <h3 className="text-sm text-muted-foreground">Ödeme türleri, son 30 gün</h3>
        <p className="text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">{formatKurus(total)}</p>
      </div>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">Son 30 günde ödeme alınmadı.</p>
      ) : (
        <>
          {/* Parts sit 2px apart; only the bar's two outer ends are rounded */}
          <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
            {methods.map((method, index) =>
              method.amountKurus > 0 ? (
                <span key={method.method} className={METHOD[method.method].color} style={{ flexGrow: shares[index] || 1 }} />
              ) : null,
            )}
          </div>
          <ul className="grid gap-2">
            {methods.map((method, index) => (
              <li key={method.method} className="grid grid-cols-[auto_1fr_auto] items-baseline gap-x-2">
                <span aria-hidden className={`size-2.5 rounded-xs ${METHOD[method.method].color}`} />
                <span>
                  <span className="font-medium">{METHOD[method.method].label}</span>
                  <span className="ml-2 text-sm text-muted-foreground tabular-nums">%{shares[index]}</span>
                </span>
                <span className="text-right text-sm tabular-nums">
                  {formatKurus(method.amountKurus)}
                  <span className="block text-xs text-muted-foreground">{method.count} ödeme</span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
