import { z } from "zod";
import { restaurantNameSchema } from "./restaurant.js";

// Normalize first, then validate: " Ali@X.com " becomes "ali@x.com"
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

// Upper bound keeps argon2 hashing cheap enough to avoid DoS; never trim passwords
export const passwordSchema = z.string().min(8).max(128);

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  password: passwordSchema,
  restaurantName: restaurantNameSchema,
});

// Login must not re-apply the signup policy: tightening it later would lock out existing users
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  // Optional: defaults to the user's oldest membership
  restaurantId: z.uuid().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
