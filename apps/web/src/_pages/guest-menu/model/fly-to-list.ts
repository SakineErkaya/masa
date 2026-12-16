import gsap from "gsap";
import { reducedMotion } from "./use-turntable";

// The plate leaves the table and arcs into the list button. A copy flies, so the page underneath
// is never touched, and the copy removes itself.
export function flyToList(plate: Element, button: Element) {
  if (reducedMotion()) return;
  const from = plate.getBoundingClientRect();
  const to = button.getBoundingClientRect();
  const copy = plate.cloneNode(true) as HTMLElement;
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    zIndex: "40",
    pointerEvents: "none",
  });
  document.body.append(copy);

  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  gsap
    .timeline({ onComplete: () => copy.remove() })
    // Different eases sideways and down are what bends the path into an arc
    .to(copy, { x, rotation: 220, scale: 34 / from.width, duration: 0.65, ease: "power1.inOut" }, 0)
    .to(copy, { y, duration: 0.65, ease: "back.in(1.4)" }, 0)
    .fromTo(button, { scale: 1 }, { scale: 1.12, duration: 0.14, yoyo: true, repeat: 1, clearProps: "scale" });
}
