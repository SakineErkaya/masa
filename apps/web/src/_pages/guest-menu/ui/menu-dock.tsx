import { cn } from "@repo/ui/lib/utils";
import type { ReactNode } from "react";
import type { Dish, GuestCategory } from "../model/dish";
import { groundOf } from "../model/ground";
import { Plate } from "./plate";
import { ScrollRow } from "./scroll-row";
import styles from "./turntable.module.css";

type MenuDockProps = {
  categories: GuestCategory[];
  dishes: Dish[];
  // Place of the dish in front
  front: number;
  // The category on screen; the overview scrolls through them without turning the wheel
  categoryId: string;
  // The overview already shows every plate, so the row of small ones goes away
  showDishes: boolean;
  onSelectDish: (item: number) => void;
  onSelectCategory: (id: string) => void;
  children: ReactNode;
};

// Within thumb's reach: every dish of the category in front, and the categories
export function MenuDock({
  categories,
  dishes,
  front,
  categoryId,
  showDishes,
  onSelectDish,
  onSelectCategory,
  children,
}: MenuDockProps) {
  return (
    <div className={styles.dock}>
      {showDishes && (
        // key: a new category starts with a fresh row, scrolled to its start
        <ScrollRow
          key={categoryId}
          label="Bu bölümdeki ürünler"
          className="gap-2 px-1 py-2 [@media(max-height:43rem)]:hidden"
        >
          {dishes.map((dish, item) =>
            dish.categoryId === categoryId ? (
              <button
                key={dish.id}
                type="button"
                aria-label={dish.name}
                aria-current={item === front || undefined}
                onClick={() => onSelectDish(item)}
                style={{ "--ground": groundOf(item, dishes.length) }}
                className={cn(
                  "size-11.5 shrink-0 rounded-full outline-offset-3 focus-visible:outline-3 focus-visible:outline-white",
                  "motion-safe:animate-reveal motion-safe:transition-[scale,opacity,box-shadow] motion-safe:duration-300",
                  item === front ? "scale-110 ring-[2.5px] ring-white" : "opacity-80",
                )}
              >
                <Plate image={dish.image} size="small" soldOut={!dish.isAvailable} />
              </button>
            ) : null,
          )}
        </ScrollRow>
      )}

      <nav aria-label="Menü bölümleri">
        <ScrollRow className="gap-0.5">
          {categories.map((category) => {
            const active = category.id === categoryId;
            return (
              <button
                key={category.id}
                type="button"
                aria-current={active || undefined}
                onClick={() => onSelectCategory(category.id)}
                className={cn(
                  "min-h-11.5 shrink-0 px-3 text-lg whitespace-nowrap focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-white",
                  active ? "font-extrabold underline decoration-2 underline-offset-8" : "font-medium opacity-85",
                )}
              >
                {category.name}
              </button>
            );
          })}
        </ScrollRow>
      </nav>

      {children}
    </div>
  );
}
