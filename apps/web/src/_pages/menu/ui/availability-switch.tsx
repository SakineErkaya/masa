"use client";

import type { MenuItem } from "@repo/shared/menu";
import { Switch } from "@repo/ui/components/switch";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import { menuApi } from "../api/menu-api";

// Flipped mid-service ("we're out of burgers"), so it must feel instant: the switch moves
// right away and snaps back by itself if the request fails (the optimistic value ends with the transition).
export function AvailabilitySwitch({ item, hideLabel = false }: { item: MenuItem; hideLabel?: boolean }) {
  const router = useRouter();
  const [available, setOptimistic] = useOptimistic(item.isAvailable);
  const [, startTransition] = useTransition();

  function toggle(next: boolean) {
    startTransition(async () => {
      setOptimistic(next);
      try {
        await menuApi.updateItem(item.id, { isAvailable: next });
        router.refresh();
      } catch {
        // Nothing else to do: the switch returns to the saved state
      }
    });
  }

  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <Switch checked={available} onCheckedChange={toggle} aria-label={`${item.name} satışta`} />
      {!hideLabel && <span className="w-12 max-sm:hidden">{available ? "Satışta" : "Tükendi"}</span>}
    </label>
  );
}
