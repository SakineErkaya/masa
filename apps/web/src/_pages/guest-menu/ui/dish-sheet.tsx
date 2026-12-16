"use client";

import { formatKurus } from "@repo/shared/money";
import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { cn } from "@repo/ui/lib/utils";
import { useState } from "react";
import { allergenNames } from "@/entities/menu";
import {
  groupHint,
  isFull,
  isSingleChoice,
  toggleChoice,
  unansweredGroup,
  unitPrice,
  whyUnavailable,
  type ChoiceGroup,
} from "../model/choices";
import type { Dish } from "../model/dish";
import { QuantityStepper } from "./quantity-stepper";

type DishSheetProps = {
  dish: Dish;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (dish: Dish, modifierIds: string[], quantity: number) => void;
};

// Everything about one dish: full description and allergens, its choices, how many
export function DishSheet({ dish, open, onOpenChange, onAdd }: DishSheetProps) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const reason = whyUnavailable(dish);
  const unanswered = unansweredGroup(dish, chosen);

  return (
    <Sheet open={open} onOpenChange={onOpenChange} side="center">
      <SheetHeader title={dish.name} description={dish.description} />
      <SheetBody className="grid content-start gap-6 text-base">
        <p>
          <span className="font-semibold">Alerjenler: </span>
          {/* An empty list may also mean nobody filled it in, so it never says "free of allergens" */}
          {dish.allergens.length > 0
            ? allergenNames(dish.allergens)
            : "Bildirilmiş alerjen yok. Hassasiyetiniz varsa garsona sorun."}
        </p>
        {dish.modifierGroups.map((group) => (
          <ChoiceFieldset
            key={group.id}
            group={group}
            chosen={chosen}
            onToggle={(id) => setChosen((ids) => toggleChoice(group, ids, id))}
          />
        ))}
      </SheetBody>
      <SheetFooter className="flex-nowrap gap-3">
        {reason ? (
          <p className="w-full py-3 text-center text-lg font-semibold">{reason}</p>
        ) : (
          <>
            <QuantityStepper name={dish.name} value={quantity} min={1} onChange={setQuantity} />
            <Button
              className="h-12 min-w-0 flex-1 rounded-full text-base font-bold whitespace-normal"
              disabled={unanswered !== undefined}
              onClick={() => onAdd(dish, chosen, quantity)}
            >
              {unanswered ? `${unanswered.name} seçin` : `Ekle, ${formatKurus(unitPrice(dish, chosen) * quantity)}`}
            </Button>
          </>
        )}
      </SheetFooter>
    </Sheet>
  );
}

type ChoiceFieldsetProps = { group: ChoiceGroup; chosen: string[]; onToggle: (id: string) => void };

function ChoiceFieldset({ group, chosen, onToggle }: ChoiceFieldsetProps) {
  const single = isSingleChoice(group);
  // Single choices can always be swapped; with several, the rest lock once the limit is reached
  const locked = !single && isFull(group, chosen);
  return (
    <fieldset>
      <legend className="mb-2.5 font-bold">
        {group.name} <span className="ml-1 font-normal text-muted-foreground">{groupHint(group)}</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {group.modifiers.map((modifier) => {
          const checked = chosen.includes(modifier.id);
          const disabled = !modifier.isAvailable || (locked && !checked);
          return (
            <label
              key={modifier.id}
              className={cn(
                "relative flex min-h-12 items-center gap-2 rounded-full border border-input px-4.5 transition-colors",
                "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                checked && "border-primary bg-primary text-primary-foreground",
                disabled ? "text-muted-foreground" : "cursor-pointer",
              )}
            >
              <input
                // An optional single choice can be taken back, which a radio button can't do
                type={single && group.minSelect > 0 ? "radio" : "checkbox"}
                name={group.id}
                checked={checked}
                disabled={disabled}
                onChange={() => onToggle(modifier.id)}
                className="absolute inset-0 cursor-[inherit] opacity-0"
              />
              <span className={cn(!modifier.isAvailable && "line-through")}>{modifier.name}</span>
              {!modifier.isAvailable && <span className="text-sm">tükendi</span>}
              {modifier.isAvailable && modifier.priceDeltaKurus > 0 && (
                <span className="text-sm tabular-nums">+{formatKurus(modifier.priceDeltaKurus)}</span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
