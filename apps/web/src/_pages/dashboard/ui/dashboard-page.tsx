import { buttonVariants } from "@repo/ui/components/button";
import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/entities/session/index.server";

export const metadata: Metadata = { title: "Panel" };

// Placeholder home: real content (today's orders, open tables) comes with the ordering/floor modules.
// The layout already checks the session, but a layout does not re-run on client navigation,
// so every page checks it again (cached, no extra request).
export async function DashboardPage() {
  const session = await requireSession();
  return (
    <main className="grid gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Hoş geldin, {session.user.name}</h1>
      <p className="text-muted-foreground">Siparişler ve masalar yakında burada. Şimdilik menüyü düzenleyebilirsin.</p>
      <Link href="/dashboard/menu" className={buttonVariants({ variant: "outline", className: "justify-self-start" })}>
        Menüye git
      </Link>
    </main>
  );
}
