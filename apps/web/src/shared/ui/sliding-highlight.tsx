"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";

type Box = { left: number; top: number; width: number; height: number };

const sameBox = (a: Box | undefined, b: Box) =>
  a?.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;

// One coloured background that slides to the selected option, instead of one per option.
// Goes first inside a `relative isolate` container; the selected option carries `data-current`
// (shadcn's `data-selected:` variant only matches the value "true").
// Until it is measured (server HTML), it renders nothing and the option's own
// `not-group-data-sliding/options:` background shows, so the selection is visible without JavaScript.
export function useSlidingHighlight<T extends HTMLElement>(selected: string | number | undefined) {
  const containerRef = useRef<T>(null);
  const [box, setBox] = useState<Box>();

  // Before paint, so the highlight never shows in the old place for a frame
  useLayoutEffect(() => {
    const container = containerRef.current;
    const option = container?.querySelector<HTMLElement>("[data-current]");
    if (!container || !option) return;
    // offset* ignores transforms, so a panel that is still sliding in measures correctly
    const measure = () => {
      const next = { left: option.offsetLeft, top: option.offsetTop, width: option.offsetWidth, height: option.offsetHeight };
      setBox((current) => (sameBox(current, next) ? current : next));
    };
    measure();
    // Options move when the window narrows, a label changes or the font arrives
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    for (const child of container.children) observer.observe(child);
    return () => observer.disconnect();
  }, [selected]);

  return { containerRef: containerRef as RefObject<T>, box };
}

export function SlidingHighlight({ box, className }: { box?: Box; className: string }) {
  if (!box) return null;
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute top-0 left-0 -z-10 bg-primary motion-safe:transition-[translate,width,height] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.3,0.9,0.3,1)] ${className}`}
      style={{ translate: `${box.left}px ${box.top}px`, width: box.width, height: box.height }}
    />
  );
}
