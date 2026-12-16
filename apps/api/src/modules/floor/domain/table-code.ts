import { randomBytes } from "node:crypto";

// 9 random bytes = 72 bits: far too many to try out, still short enough for a QR that scans easily
export function newTableCode(): string {
  return randomBytes(9).toString("base64url");
}

// Only checks length and characters, so junk addresses never reach the database
export function isTableCode(input: string): boolean {
  return /^[A-Za-z0-9_-]{8,32}$/.test(input);
}
