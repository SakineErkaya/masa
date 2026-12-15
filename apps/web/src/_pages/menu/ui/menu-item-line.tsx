import { formatKurus } from "@repo/shared/money";
import type { MenuItem } from "@repo/shared/menu";
import type { ReactNode } from "react";
import { allergenLabel, allergenNames } from "../model/labels";
import { StationMark } from "./station-mark";

// One line of the menu, read like a printed menu: name, dotted leader, price.
// `actions` holds the editing controls; staff without edit rights see the bare line.
export function MenuItemLine({ item, actions }: { item: MenuItem; actions?: ReactNode }) {
  const soldOut = !item.isAvailable;
  return (
    <li className="grid items-start gap-x-6 gap-y-2 py-3 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className={soldOut ? "font-medium text-muted-foreground" : "font-medium"}>{item.name}</span>
          <span aria-hidden className="mb-1 min-w-6 flex-1 border-b border-dotted border-foreground/25" />
          <span className={`whitespace-nowrap tabular-nums ${soldOut ? "text-muted-foreground line-through" : ""}`}>
            {formatKurus(item.priceKurus)}
          </span>
        </div>
        {item.description && <p className="mt-0.5 text-sm text-muted-foreground">{item.description}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <StationMark station={item.station} />
          {soldOut && <span className="text-xs font-medium text-destructive">Tükendi</span>}
          {item.allergens.length > 0 && (
            <span className="text-xs text-muted-foreground">
              Alerjen: {allergenNames(item.allergens)}
            </span>
          )}
        </div>
      </div>
      {actions && <div className="flex items-center justify-between gap-2 sm:self-center">{actions}</div>}
    </li>
  );
}
