"use client";

import type { Role } from "@repo/shared/auth";
import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetHeader } from "@repo/ui/components/sheet";
import { MenuIcon } from "lucide-react";
import { useState } from "react";
import { DashboardNav } from "./dashboard-nav";

// Below lg the sidebar has no room: a button in the header opens the same navigation from the left
export function MobileNav({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Menüyü aç"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="lg:hidden"
      >
        <MenuIcon />
      </Button>
      <Sheet side="left" open={open} onOpenChange={setOpen}>
        <SheetHeader title="Masa" description="Restoran yönetimi" />
        <SheetBody className="px-3">
          <DashboardNav role={role} onNavigate={() => setOpen(false)} />
        </SheetBody>
      </Sheet>
    </>
  );
}
