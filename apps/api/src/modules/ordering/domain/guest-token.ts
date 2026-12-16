import { createHash, randomBytes } from "node:crypto";

// 256 random bits, so a fast hash is enough: there is nothing to guess
export const newGuestToken = () => randomBytes(32).toString("base64url");
// Only the hash is stored: a leaked database can't be used to act as a guest
export const hashGuestToken = (token: string) => createHash("sha256").update(token).digest("hex");
