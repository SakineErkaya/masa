import { cn } from "@repo/ui/lib/utils";
import Image from "next/image";
import type { Dish } from "../model/dish";
import styles from "./plate.module.css";

type PlateProps = {
  image: Dish["image"];
  size: "small" | "large";
  soldOut?: boolean;
  // The plate in front: its photo is the most important thing on the page
  eager?: boolean;
  className?: string;
};

// Porcelain is always there: it shows until the photo arrives, and for dishes without one.
// Decorative: the dish name is always next to it, so the photo has no alt text of its own.
export function Plate({ image, size, soldOut, eager, className }: PlateProps) {
  return (
    <span className={cn(styles.porcelain, soldOut && "brightness-75 grayscale", className)}>
      {image && (
        <Image
          src={size === "large" ? image.url : image.thumbnailUrl}
          alt=""
          fill
          // The API already made small WebP files
          unoptimized
          draggable={false}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          // The thumbnail is usually there already (the strip shows it), so the photo starts blurry, not blank
          style={size === "large" ? { backgroundImage: `url(${image.thumbnailUrl})` } : undefined}
          className="bg-cover object-cover"
        />
      )}
    </span>
  );
}
