import type { ReactNode } from "react";

// Shared frame for the signed-out pages (login, register)
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6">
      <p className="text-2xl font-semibold tracking-tight">Masa</p>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
