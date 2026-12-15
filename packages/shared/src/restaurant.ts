import { z } from "zod";

export const restaurantNameSchema = z.string().trim().min(2, "Restoran adı en az 2 karakter olmalı").max(100);

export const updateRestaurantSchema = z.object({
  name: restaurantNameSchema,
});

export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;
