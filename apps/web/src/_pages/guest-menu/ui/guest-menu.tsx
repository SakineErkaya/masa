"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { whyUnavailable } from "../model/choices";
import { dishesOf, type Dish, type GuestCategory } from "../model/dish";
import { useClosedNotice } from "../model/closed-notice";
import { flyToList } from "../model/fly-to-list";
import { groundOf } from "../model/ground";
import { readList } from "../model/guest-list";
import { ORDER_STATUS, whyNotSendable } from "../model/order-status";
import { useGuestList } from "../model/use-guest-list";
import { useTableOrders, type Outcome } from "../model/use-table-orders";
import { useTurntable } from "../model/use-turntable";
import { itemAt } from "../model/wheel";
import { ActionBar } from "./action-bar";
import { CallButtons } from "./call-buttons";
import { ClosedScreen } from "./closed-screen";
import { dishSummary } from "./dish-price";
import { DishSheet } from "./dish-sheet";
import { ListSheet } from "./list-sheet";
import { MenuDock } from "./menu-dock";
import { OrderBar } from "./order-bar";
import { OrderScreen } from "./order-screen";
import { Sofra, type SofraHandle } from "./sofra";
import { Turntable } from "./turntable";
import styles from "./turntable.module.css";

type GuestMenuProps = {
  slug: string;
  restaurantName: string;
  // null: the menu was opened without a table's QR
  tableName: string | null;
  // null: no known table, so nothing can be ordered from here
  tableCode: string | null;
  categories: GuestCategory[];
};

// Two views of one menu, the turntable and the overview ("Sofra"), above a shared dock
export function GuestMenu({ slug, restaurantName, tableName, tableCode, categories }: GuestMenuProps) {
  const dishes = dishesOf(categories);
  const count = dishes.length;
  const wheel = useTurntable(count);
  const list = useGuestList(slug);
  const lines = readList(list.lines, dishes);
  const table = useTableOrders(slug, tableCode);
  const closedNotice = useClosedNotice(slug, tableCode, table.closed);
  const router = useRouter();

  const screen = useRef<HTMLElement>(null);
  const listButton = useRef<HTMLButtonElement>(null);
  const sofra = useRef<SofraHandle>(null);

  const [overview, setOverview] = useState(false);
  const [overviewCategory, setOverviewCategory] = useState("");
  // The dish stays after closing, so the sheet doesn't go blank while it slides away.
  // visit: every opening starts with fresh choices
  const [sheet, setSheet] = useState<{ dish: Dish; open: boolean; visit: number } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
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

  async function sendOrder(totalKurus: number): Promise<Outcome> {
    const outcome = await table.send(list.lines, totalKurus);
    if (outcome.ok) {
      list.clear();
      setListOpen(false);
      setOrderOpen(true);
    } else if (outcome.reason === "PRICE_CHANGED" || outcome.reason === "MENU_CHANGED") {
      // Fetches the menu again; the list then shows today's prices and what is gone
      router.refresh();
    }
    return outcome;
  }

  const hasOrders = table.orders.length > 0;

  return (
    <main ref={screen} className={styles.screen} data-ordered={hasOrders || undefined} style={{ backgroundColor: ground }}>
      <header className="relative z-10 flex h-14 shrink-0 items-center gap-3 px-5.5 pt-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base leading-5 font-semibold">{restaurantName}</h1>
          {tableName && <p className="truncate text-sm leading-5 opacity-85">{tableName}</p>}
        </div>
        {tableCode && <CallButtons call={table.call} onCall={table.askForWaiter} onCancel={table.cancelWaiter} />}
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
        <OrderBar orders={table.orders} onOpen={() => setOrderOpen(true)} />
        <ActionBar
          overview={overview}
          onToggleOverview={() => setOverview(!overview)}
          addLabel={whyUnavailable(front) ?? (front.modifierGroups.length > 0 ? "Seç ve ekle" : "Ekle")}
          onAdd={whyUnavailable(front) ? undefined : () => addOrAsk(front)}
          lines={lines}
          listButton={listButton}
          onOpenList={() => {
            setListOpen(true);
            // A friend may have opened the table meanwhile, and then the code can be typed here
            void table.refresh();
          }}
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
        onNoteChange={list.setNote}
        onClear={list.clear}
        ordering={
          tableCode
            ? {
                isAdmitted: table.isAdmitted,
                canJoin: table.canJoin,
                blocked: whyNotSendable(lines, table.orders),
                onSend: sendOrder,
                onJoin: table.join,
              }
            : null
        }
      />
      <OrderScreen
        orders={table.orders}
        dishes={dishes}
        ground={ground}
        tableName={tableName}
        joinCode={table.joinCode}
        canJoin={table.canJoin}
        open={orderOpen}
        onClose={() => {
          setOrderOpen(false);
          // The browser returns the focus to what opened the screen; after sending, that was the
          // list, which is gone, so the wheel takes it
          if (document.activeElement === document.body) wheel.stage.current?.focus({ preventScroll: true });
        }}
        onJoin={table.join}
      />

      <ClosedScreen
        closed={table.closed}
        dishes={dishes}
        ground={ground}
        tableName={tableName}
        open={closedNotice.isOpen}
        onClose={() => {
          closedNotice.dismiss();
          if (document.activeElement === document.body) wheel.stage.current?.focus({ preventScroll: true });
        }}
      />

      <p className="sr-only" aria-live="polite">
        {!overview && dishSummary(front)}
      </p>
      <p className="sr-only" role="status">
        {added}
      </p>
      {/* Screen readers hear the order move on. Not inside the order bar: a live region there
          would be left out of the button's name */}
      <p className="sr-only" role="status">
        {table.orders[0] && ORDER_STATUS[table.orders[0].state].title}
      </p>
    </main>
  );
}
