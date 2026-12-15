import type { ReactNode } from "react";

// Top of every panel page: what this page is, what can be done here, and its main action
export function PageHeader({
  title,
  description,
  tips,
  actions,
}: {
  title: string;
  description: string;
  // Two or three short sentences, each naming one thing the person can do on this page
  tips: string[];
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
      <div className="grid max-w-2xl gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p>{description}</p>
        <ul className="mt-1 grid list-disc gap-x-8 gap-y-0.5 pl-4 text-sm text-muted-foreground">
          {tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
