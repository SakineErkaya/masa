import { z } from "zod";
import { restaurantNameSchema } from "./restaurant.js";

// Normalize first, then validate: " Ali@X.com " becomes "ali@x.com"
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

// Upper bound keeps argon2 hashing cheap enough to avoid DoS; never trim passwords
export const passwordSchema = z.string().min(8, "Parola en az 8 karakter olmalı").max(128, "Parola en fazla 128 karakter olabilir");

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Adınızı girin").max(100),
  email: emailSchema,
  password: passwordSchema,
  restaurantName: restaurantNameSchema,
});

// "Şifremi unuttum": the answer is the same whether or not the account exists
export const forgotPasswordSchema = z.object({ email: emailSchema });
// The token comes from the link in the e-mail; the new password follows the signup policy
export const resetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: passwordSchema,
});

// Login must not re-apply the signup policy: tightening it later would lock out existing users
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Parolanızı girin").max(128),
  // Optional: defaults to the user's oldest membership
  restaurantId: z.uuid().optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// Must match the Role enum in apps/api/prisma/schema.prisma (the API's toProfile is typed against this)
export const roleSchema = z.enum(["OWNER", "MANAGER", "WAITER", "KITCHEN", "CASHIER"]);

// Response of login, register, refresh and GET /auth/me. Tokens never appear here: they are httpOnly cookies.
export const authProfileSchema = z.object({
  user: z.object({ id: z.uuid(), name: z.string(), email: z.email() }),
  restaurant: z.object({ id: z.uuid(), name: z.string() }),
  role: roleSchema,
});

export type Role = z.infer<typeof roleSchema>;
export type AuthProfile = z.infer<typeof authProfileSchema>;

// Cookie names are part of the contract: the API sets them, the web's proxy and server code read them
// `device` is a kitchen tablet's refresh token, apart from a person's: both can live in one browser
export const AUTH_COOKIES = { access: "access_token", refresh: "refresh_token", device: "device_token" } as const;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
