import type { ReactNode } from "react";

// Label and value pairs in a summary panel
export function DetailList({ children }: { children: ReactNode }) {
  return <dl className="grid divide-y divide-border/60 text-sm">{children}</dl>;
}

export function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 py-2.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}
