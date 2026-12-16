import { formatKurus } from "@repo/shared/money";
import { whyUnavailable } from "../model/choices";
import type { Dish } from "../model/dish";

// Shown wherever a dish is: its price, or why it can't be ordered
export const priceOrReason = (dish: Dish) => whyUnavailable(dish) ?? formatKurus(dish.priceKurus);

// What a screen reader hears when a dish comes to the front
export const dishSummary = (dish: Dish) => `${dish.name}, ${priceOrReason(dish)}`;
