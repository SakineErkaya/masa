"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { PlusIcon } from "lucide-react";
import { useImperativeHandle, useRef, type Ref } from "react";
import { whyUnavailable } from "../model/choices";
import type { Dish, GuestCategory } from "../model/dish";
import { groundOf } from "../model/ground";
import { reducedMotion } from "../model/use-turntable";
import { priceOrReason } from "./dish-price";
import { Plate } from "./plate";
import styles from "./sofra.module.css";

export type SofraHandle = { scrollToCategory: (id: string) => void };

type SofraProps = {
  ref: Ref<SofraHandle>;
  open: boolean;
  categories: GuestCategory[];
  dishes: Dish[];
  front: Dish;
  // The big plate on the turntable, where the camera starts and lands
  getStagePlate: () => Element | null | undefined;
  onPick: (dish: Dish) => void;
  onAdd: (dish: Dish) => void;
  onCategoryChange: (id: string) => void;
};

// How to move the camera so that this small plate covers the big one
function closeUp(camera: Element, small: Element, big: Element) {
  const view = camera.getBoundingClientRect();
  const from = small.getBoundingClientRect();
  const to = big.getBoundingClientRect();
  const centerX = from.left + from.width / 2;
  const centerY = from.top + from.height / 2;
  return {
    transformOrigin: `${centerX - view.left}px ${centerY - view.top}px`,
    x: to.left + to.width / 2 - centerX,
    y: to.top + to.height / 2 - centerY,
    scale: to.width / from.width,
  };
}

/**
 * The whole menu seen from above. It opens by pulling the camera back from the plate in front,
 * and picking a dish dives back into it. Also the page's plain, complete list of dishes.
 */
export function Sofra({
  ref,
  open,
  categories,
  dishes,
  front,
  getStagePlate,
  onPick,
  onAdd,
  onCategoryChange,
}: SofraProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  const plateOf = (dish: Dish) => camera.current?.querySelector(`[data-dish="${dish.id}"]`);

  const { contextSafe } = useGSAP(
    () => {
      leaving.current = false;
      const small = plateOf(front);
      const big = getStagePlate();
      if (!camera.current || !scroller.current || !small || !big) return;
      gsap.set(camera.current, { clearProps: "transform,transformOrigin" });
      if (!open) return;

      // Start with the dish the guest was looking at, a third of the way down
      const box = scroller.current.getBoundingClientRect();
      scroller.current.scrollTop += small.getBoundingClientRect().top - box.top - box.height / 3;
      reportCategory();
      if (!reducedMotion()) {
        gsap.from(camera.current, { ...closeUp(camera.current, small, big), duration: 0.76, ease: "power3.out" });
      }
    },
    { dependencies: [open] },
  );

  const pick = contextSafe((dish: Dish) => {
    const small = plateOf(dish);
    const big = getStagePlate();
    // A second tap while the camera is already on its way
    if (leaving.current) return;
    if (reducedMotion() || !camera.current || !small || !big) return onPick(dish);
    leaving.current = true;
    gsap.killTweensOf(camera.current);
    gsap.set(camera.current, { clearProps: "transform,transformOrigin" });
    gsap.to(camera.current, {
      ...closeUp(camera.current, small, big),
      duration: 0.46,
      ease: "power2.inOut",
      onComplete: () => onPick(dish),
    });
  });

  // The category under the upper part of the screen; at the very end, the last one
  function reportCategory() {
    const element = scroller.current;
    if (!element) return;
    const sections = [...element.querySelectorAll<HTMLElement>("[data-category]")];
    const atEnd = element.scrollTop + element.clientHeight > element.scrollHeight - 6;
    const line = element.scrollTop + element.clientHeight * 0.4;
    const current = atEnd ? sections.at(-1) : sections.filter((section) => section.offsetTop <= line).at(-1);
    const id = (current ?? sections[0])?.dataset["category"];
    if (id) onCategoryChange(id);
  }

  useImperativeHandle(ref, () => ({
    scrollToCategory(id) {
      const section = scroller.current?.querySelector<HTMLElement>(`[data-category="${id}"]`);
      scroller.current?.scrollTo({ top: section?.offsetTop, behavior: reducedMotion() ? "auto" : "smooth" });
    },
  }));

  return (
    <div
      ref={scroller}
      data-view="sofra"
      inert={!open}
      className={styles.scroller}
      style={{ visibility: open ? undefined : "hidden" }}
      onScroll={() => open && !leaving.current && reportCategory()}
    >
      <div ref={camera} className={styles.camera}>
        {categories.map((category) => (
          <section key={category.id} data-category={category.id} aria-label={category.name}>
            <h2 className="px-2.5 pt-3 pb-6 text-5xl leading-none font-light tracking-tight text-balance">
              {category.name}
            </h2>
            <ul className={styles.plates}>
              {dishes.map((dish, item) =>
                dish.categoryId === category.id ? (
                  <li key={dish.id} style={{ "--ground": groundOf(item, dishes.length) }}>
                    <button type="button" className={styles.dish} onClick={() => pick(dish)}>
                      <span data-dish={dish.id} className="mx-auto block w-full max-w-33">
                        <Plate image={dish.image} size="small" soldOut={!dish.isAvailable} className={styles.curve} />
                      </span>
                      <span className="mt-2.5 block text-base leading-tight font-bold wrap-break-word">
                        {dish.name}
                      </span>
                      <span className="mt-1 block font-semibold tabular-nums">{priceOrReason(dish)}</span>
                    </button>
                    {!whyUnavailable(dish) && (
                      <button
                        type="button"
                        aria-label={`${dish.name} ekle`}
                        className={styles.add}
                        onClick={() => onAdd(dish)}
                      >
                        <span>
                          <PlusIcon aria-hidden className="size-5" />
                        </span>
                      </button>
                    )}
                  </li>
                ) : null,
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
