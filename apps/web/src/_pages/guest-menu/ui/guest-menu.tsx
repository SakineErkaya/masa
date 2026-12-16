"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { whyUnavailable } from "../model/choices";
import { dishesOf, type Dish, type GuestCategory } from "../model/dish";
import { flyToList } from "../model/fly-to-list";
import { groundOf } from "../model/ground";
import { readList } from "../model/guest-list";
import { useGuestList } from "../model/use-guest-list";
import { useTurntable } from "../model/use-turntable";
import { itemAt } from "../model/wheel";
import { ActionBar } from "./action-bar";
import { dishSummary } from "./dish-price";
import { DishSheet } from "./dish-sheet";
import { ListSheet } from "./list-sheet";
import { MenuDock } from "./menu-dock";
import { Sofra, type SofraHandle } from "./sofra";
import { Turntable } from "./turntable";
import styles from "./turntable.module.css";

type GuestMenuProps = {
  slug: string;
  restaurantName: string;
  // null: the menu was opened without a table's QR
  tableName: string | null;
  categories: GuestCategory[];
};

// Two views of one menu, the turntable and the overview ("Sofra"), above a shared dock
export function GuestMenu({ slug, restaurantName, tableName, categories }: GuestMenuProps) {
  const dishes = dishesOf(categories);
  const count = dishes.length;
  const wheel = useTurntable(count);
  const list = useGuestList(slug);
  const lines = readList(list.lines, dishes);

  const screen = useRef<HTMLElement>(null);
  const listButton = useRef<HTMLButtonElement>(null);
  const sofra = useRef<SofraHandle>(null);

  const [overview, setOverview] = useState(false);
  const [overviewCategory, setOverviewCategory] = useState("");
  // The dish stays after closing, so the sheet doesn't go blank while it slides away.
  // visit: every opening starts with fresh choices
  const [sheet, setSheet] = useState<{ dish: Dish; open: boolean; visit: number } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [added, setAdded] = useState("");

  const frontItem = itemAt(wheel.current, count);
  const front = dishes[frontItem];
  if (!front) return null;

  const categoryId = overview ? overviewCategory || front.categoryId : front.categoryId;
  const firstOf = (id: string) => dishes.findIndex((dish) => dish.categoryId === id);
  const ground = groundOf(overview ? firstOf(categoryId) : frontItem, count);
  const plateIn = (view: "tabla" | "sofra", dish: Dish) =>
    screen.current?.querySelector(`[data-view="${view}"] [data-dish="${dish.id}"] > *`);

  const openDish = (dish: Dish) => setSheet((last) => ({ dish, open: true, visit: (last?.visit ?? 0) + 1 }));
  const closeDish = () => setSheet((last) => last && { ...last, open: false });

  function addToList(dish: Dish, modifierIds: string[], quantity: number) {
    list.add({ itemId: dish.id, name: dish.name, modifierIds, quantity });
    setAdded(`${dish.name} listenize eklendi`);
    closeDish();
    const plate = plateIn(overview ? "sofra" : "tabla", dish);
    if (plate && listButton.current) flyToList(plate, listButton.current);
  }
  // Nothing to choose: straight to the list. Otherwise the sheet asks.
  const addOrAsk = (dish: Dish) => (dish.modifierGroups.length > 0 ? openDish(dish) : addToList(dish, [], 1));

  return (
    <main ref={screen} className={styles.screen} style={{ backgroundColor: ground }}>
      <header className="flex h-11 shrink-0 gap-4 px-5.5 pt-5 text-base leading-6 font-semibold">
        <h1 className="min-w-0 flex-1 truncate">{restaurantName}</h1>
        {tableName && <p className="max-w-1/2 shrink-0 truncate">{tableName}</p>}
      </header>

      <div className={styles.area}>
        <Turntable dishes={dishes} wheel={wheel} hidden={overview} onOpenDish={() => openDish(front)} />
        <Sofra
          ref={sofra}
          open={overview}
          categories={categories}
          dishes={dishes}
          front={front}
          getStagePlate={() => plateIn("tabla", front)}
          onPick={(dish) => {
            wheel.jumpToItem(dishes.indexOf(dish));
            // The tapped button disappears with the overview: hand the focus to the wheel, which
            // can only take it once it is visible again, hence flushSync
            flushSync(() => setOverview(false));
            wheel.stage.current?.focus({ preventScroll: true });
          }}
          onAdd={addOrAsk}
          onCategoryChange={setOverviewCategory}
        />
      </div>

      <MenuDock
        categories={categories}
        dishes={dishes}
        front={frontItem}
        categoryId={categoryId}
        showDishes={!overview}
        onSelectDish={wheel.turnToItem}
        onSelectCategory={(id) => (overview ? sofra.current?.scrollToCategory(id) : wheel.turnToItem(firstOf(id)))}
      >
        <ActionBar
          overview={overview}
          onToggleOverview={() => setOverview(!overview)}
          addLabel={whyUnavailable(front) ?? (front.modifierGroups.length > 0 ? "Seç ve ekle" : "Ekle")}
          onAdd={whyUnavailable(front) ? undefined : () => addOrAsk(front)}
          lines={lines}
          listButton={listButton}
          onOpenList={() => setListOpen(true)}
        />
      </MenuDock>

      {sheet && (
        <DishSheet
          key={sheet.visit}
          dish={sheet.dish}
          open={sheet.open}
          onOpenChange={(open) => !open && closeDish()}
          onAdd={addToList}
        />
      )}
      <ListSheet
        lines={lines}
        open={listOpen}
        onOpenChange={setListOpen}
        onQuantityChange={list.setQuantity}
        onClear={list.clear}
      />

      <p className="sr-only" aria-live="polite">
        {!overview && dishSummary(front)}
      </p>
      <p className="sr-only" role="status">
        {added}
      </p>
    </main>
  );
}
