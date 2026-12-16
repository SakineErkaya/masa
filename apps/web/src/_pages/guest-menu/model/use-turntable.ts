"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Observer } from "gsap/Observer";
import { useRef, useState } from "react";
import { clampToWheel, glideDuration, nearestIndex, settleIndex } from "./wheel";

gsap.registerPlugin(useGSAP, Observer);

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Turns the wheel. GSAP animates one number, the position, and writes it to --pos on the stage;
 * the stylesheet works out where every plate goes from it. React only hears about it when another
 * dish comes to the front, so a spin doesn't re-render the page 60 times a second.
 */
export function useTurntable(count: number) {
  const stage = useRef<HTMLDivElement>(null);
  const wheel = useRef({ position: 0 });
  // Where the wheel is heading; differs from the position while it is still gliding
  const target = useRef(0);
  const dragged = useRef(false);
  const [current, setCurrent] = useState(0);

  const { contextSafe } = useGSAP(
    () => {
      const element = stage.current;
      if (!element) return;
      let start = 0;
      let pressed = false;
      let lastStep = 0;
      // One dish per plate width of finger travel
      const dishesPerPixel = () => 1 / (element.querySelector("[data-plate]")?.clientWidth || 250);

      const observer = Observer.create({
        target: element,
        type: "pointer,touch,wheel",
        dragMinimum: 6,
        // A finger on a moving wheel stops it
        onPress: () => {
          gsap.killTweensOf(wheel.current);
          pressed = true;
          start = wheel.current.position;
          dragged.current = false;
        },
        onDragStart: () => {
          dragged.current = true;
        },
        onDrag: (self) => {
          wheel.current.position = clampToWheel(wheel.current.position - self.deltaX * dishesPerPixel(), count);
          draw();
        },
        onRelease: (self) => {
          // Observer also reports fingers lifted elsewhere on the page, e.g. from the dock
          if (!pressed) return;
          pressed = false;
          const velocity = dragged.current ? -self.velocityX * dishesPerPixel() : 0;
          turnTo(
            settleIndex({ start, heading: target.current, position: wheel.current.position, velocity }, count),
            velocity,
          );
          // The click that ends a mouse drag comes right after this; later ones are real taps
          gsap.delayedCall(0.05, () => {
            if (!pressed) dragged.current = false;
          });
        },
        // Mouse wheel and trackpad: one dish per notch, not per pixel
        onWheel: (self) => {
          const now = performance.now();
          const delta = Math.abs(self.deltaX) > Math.abs(self.deltaY) ? self.deltaX : self.deltaY;
          if (now - lastStep < 260 || Math.abs(delta) < 8) return;
          lastStep = now;
          step(Math.sign(delta));
        },
      });
      return () => observer.kill();
    },
    { dependencies: [count], revertOnUpdate: true },
  );

  function draw() {
    stage.current?.style.setProperty("--pos", String(wheel.current.position));
    setCurrent(Math.round(wheel.current.position));
  }

  const turnTo = contextSafe((index: number, velocity = 0) => {
    target.current = index;
    const distance = index - wheel.current.position;
    gsap.killTweensOf(wheel.current);
    // A far dish: start just before it, so nobody waits for twenty plates to pass
    if (Math.abs(distance) > 5) wheel.current.position = index - Math.sign(distance) * 2.4;
    gsap.to(wheel.current, {
      position: index,
      duration: reducedMotion() ? 0 : glideDuration(distance, velocity),
      ease: "power3.out",
      onUpdate: draw,
    });
  });

  // Without turning: used while the wheel is out of sight
  const jumpToItem = contextSafe((item: number) => {
    gsap.killTweensOf(wheel.current);
    target.current = nearestIndex(target.current, item, count);
    wheel.current.position = target.current;
    draw();
  });

  const step = (direction: number) => turnTo(clampToWheel(target.current + direction, count));

  return {
    stage,
    // Position of the dish in front; itemAt() gives its place in the menu
    current,
    turnTo,
    turnToItem: (item: number) => turnTo(nearestIndex(target.current, item, count)),
    jumpToItem,
    step,
    // The browser also sends a click after a drag; that one doesn't choose a plate
    wasDragged: () => dragged.current,
  };
}

export type TurntableWheel = ReturnType<typeof useTurntable>;
