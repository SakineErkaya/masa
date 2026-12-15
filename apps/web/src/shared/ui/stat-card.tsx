import Link from "next/link";
import type { ReactNode } from "react";

const card = "grid content-start gap-1 rounded-xl border bg-card p-4 text-left motion-safe:animate-reveal";
const interactive =
  "transition-colors hover:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

type StatCardProps = {
  label: string;
  value: string;
  hint: string;
  // Position in the row: each card appears a moment after the previous one
  order: number;
} & (
  | { href?: undefined; onClick?: undefined; active?: undefined }
  // Opens the page that explains the number
  | { href: string; onClick?: undefined; active?: undefined }
  // Filters the table below; `active` shows that the filter is on
  | { href?: undefined; onClick: () => void; active: boolean }
);

export function StatCard({ label, value, hint, order, href, onClick, active }: StatCardProps) {
  const style = { animationDelay: `${order * 50}ms` };
  const content = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tracking-tight whitespace-nowrap tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground">{hint}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={`${card} ${interactive}`} style={style}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`${card} ${interactive} aria-pressed:border-primary aria-pressed:bg-accent`}
        style={style}
      >
        {content}
      </button>
    );
  }
  return (
    <div className={card} style={style}>
      {content}
    </div>
  );
}

export function StatCards({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {children}
    </section>
  );
}
