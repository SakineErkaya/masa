import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import type { Metadata } from "next";
import { requireSession } from "@/entities/session/index.server";
import { LogoutButton } from "@/features/auth";

export const metadata: Metadata = { title: "Panel" };

// Placeholder panel: proves the session flow end to end; real content comes with the menu/floor modules
export async function DashboardPage() {
  const session = await requireSession();
  return (
    <main className="mx-auto max-w-2xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>Hoş geldin, {session.user.name}</CardTitle>
          <CardDescription>
            {session.restaurant.name} · {session.role}
          </CardDescription>
          <CardAction>
            <LogoutButton />
          </CardAction>
        </CardHeader>
      </Card>
    </main>
  );
}
