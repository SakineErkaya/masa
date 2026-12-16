import { allergenNames } from "@/entities/menu";
import { nameSize, type Dish } from "../model/dish";
import { priceOrReason } from "./dish-price";
import styles from "./turntable.module.css";

// hidden: the neighbours' names, only there to slide in
export function DishText({ dish, index, hidden }: { dish: Dish; index: number; hidden: boolean }) {
  return (
    <div className={styles.dish} style={{ "--i": index }} aria-hidden={hidden}>
      <h2 className="leading-none font-light tracking-tight text-balance" style={{ fontSize: nameSize(dish.name) }}>
        {dish.name.split(/\s+/).map((word, position) => (
          <span key={position} className={styles.word} style={{ "--j": position }}>
            {word}{" "}
          </span>
        ))}
      </h2>
      <div className={styles.facts}>
        {dish.description && (
          <p className="mt-2 line-clamp-2 text-lg leading-snug [@media(max-height:43rem)]:line-clamp-1">
            {dish.description}
          </p>
        )}
        <p className="mt-1.5 text-xl font-semibold tabular-nums">{priceOrReason(dish)}</p>
        {dish.allergens.length > 0 && (
          // Two lines at most; the dish's own sheet always has the full list
          <p className="mt-2 line-clamp-2 text-sm leading-snug">Alerjen: {allergenNames(dish.allergens)}</p>
        )}
      </div>
    </div>
  );
}
