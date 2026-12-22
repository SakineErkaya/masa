import { z } from "zod";
import type { Role } from "./auth.js";

// Pairing a kitchen tablet: who may start it, see the tablets and unpair one
export const DEVICE_MANAGERS = ["OWNER", "MANAGER"] as const satisfies Role[];
export const canManageDevices = (role: Role) => (DEVICE_MANAGERS as readonly Role[]).includes(role);

// A device signs in with this role only (the token is a kitchen screen, nothing else)
export const DEVICE_ROLE = "KITCHEN" as const satisfies Role;

// Eight digits: easy to type on a tablet, and 10⁸ codes against a few live ones for ten minutes
export const PAIRING_CODE_LENGTH = 8;
export const PAIRING_TTL_MINUTES = 10;

// "4821 7730" or "4821-7730" as read off the screen; spaces and dashes don't count
export const pairingCodeSchema = z
  .string()
  .transform((code) => code.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(new RegExp(`^\\d{${PAIRING_CODE_LENGTH}}$`), `Kod ${PAIRING_CODE_LENGTH} rakamdan oluşur`));

export const deviceNameSchema = z.string().trim().min(1, "Tablete bir ad ver").max(40);

export const createPairingSchema = z.object({ name: deviceNameSchema });
export const pairDeviceSchema = z.object({ code: pairingCodeSchema });

// The code is shown once; only its hash is stored
export const pairingSchema = z.object({ code: z.string(), expiresAt: z.iso.datetime() });

// Response of pairing, device refresh and GET /auth/device
export const deviceProfileSchema = z.object({
  device: z.object({ id: z.uuid(), name: z.string() }),
  restaurant: z.object({ id: z.uuid(), name: z.string() }),
  role: z.literal(DEVICE_ROLE),
});

export const deviceSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  lastSeenAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
  pairedBy: z.string().nullable(),
});
export const devicesSchema = z.object({ devices: z.array(deviceSchema) });

export type CreatePairingInput = z.infer<typeof createPairingSchema>;
export type PairDeviceInput = z.infer<typeof pairDeviceSchema>;
export type Pairing = z.infer<typeof pairingSchema>;
export type DeviceProfile = z.infer<typeof deviceProfileSchema>;
export type Device = z.infer<typeof deviceSchema>;
