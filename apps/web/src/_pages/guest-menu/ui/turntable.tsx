import type { TurntableWheel } from "../model/use-turntable";
import type { Dish } from "../model/dish";
import { groundOf } from "../model/ground";
import { itemAt, plateIndexes } from "../model/wheel";
import { DishText } from "./dish-text";
import { Plate } from "./plate";
import styles from "./turntable.module.css";

type TurntableProps = {
  dishes: Dish[];
  wheel: TurntableWheel;
  // The overview covers the wheel: out of sight and out of reach
  hidden: boolean;
  onOpenDish: () => void;
};

export function Turntable({ dishes, wheel, hidden, onOpenDish }: TurntableProps) {
  const { stage, current, turnTo, step, wasDragged } = wheel;
  const count = dishes.length;
  // Keys are places on the wheel, not dish ids, so a plate stays the same element while it passes by
  const plates = plateIndexes(current, count).flatMap((index) => {
    const item = itemAt(index, count);
    const dish = dishes[item];
    return dish ? [{ index, dish, ground: groundOf(item, count) }] : [];
  });

  return (
    <div
      ref={stage}
      data-view="tabla"
      inert={hidden}
      className={styles.stage}
      style={{ visibility: hidden ? "hidden" : undefined }}
      role="group"
      aria-label="Menü tablası. Sağ ve sol ok tuşlarıyla çevrilir, Enter ürünün ayrıntısını açar."
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "Enter") onOpenDish();
      }}
    >
      <div className={styles.text}>
        {plates
          .filter(({ index }) => Math.abs(index - current) <= 1)
          .map(({ index, dish }) => (
            <DishText key={index} dish={dish} index={index} hidden={index !== current} />
          ))}
      </div>
      <div className={styles.slot}>
        <div className={styles.disc} />
        {plates.map(({ index, dish, ground }) => (
          <div
            key={index}
            data-plate
            data-dish={dish.id}
            className={styles.plate}
            style={{ "--i": index, "--ground": ground, zIndex: index === current ? 1 : 0 }}
            onClick={() => {
              if (wasDragged()) return;
              if (index === current) onOpenDish();
              else turnTo(index);
            }}
          >
            <Plate image={dish.image} size="large" soldOut={!dish.isAvailable} eager={index === current} />
          </div>
        ))}
      </div>
    </div>
  );
}
