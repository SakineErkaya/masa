"use client";

import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { MenuIcon } from "lucide-react";
import { useState } from "react";
import { roleLabel, type Session } from "@/entities/session";
import { LogoutButton } from "@/features/auth";
import { DashboardNav } from "./dashboard-nav";

// Below lg the sidebar has no room: a slim bar opens the same navigation as a drawer from the left
export function MobileBar({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b bg-sidebar px-3 py-2 lg:hidden">
      <Button variant="ghost" size="icon-lg" aria-label="Menüyü aç" aria-expanded={open} onClick={() => setOpen(true)}>
        <MenuIcon />
      </Button>
      <p className="truncate font-semibold tracking-tight">{session.restaurant.name}</p>

      <Sheet side="left" open={open} onOpenChange={setOpen}>
        <SheetHeader title={session.restaurant.name} description={`${session.user.name}, ${roleLabel[session.role]}`} />
        <SheetBody className="px-3">
          <DashboardNav onNavigate={() => setOpen(false)} />
        </SheetBody>
        <SheetFooter className="px-3">
          <LogoutButton />
        </SheetFooter>
      </Sheet>
    </header>
  );
}
