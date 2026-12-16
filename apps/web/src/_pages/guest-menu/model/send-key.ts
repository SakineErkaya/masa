import { z } from "zod";
import { lineKey, type SavedLine } from "./guest-list";

// After this, the same list is a second helping, not a retry
const MAX_AGE_MS = 10 * 60 * 1000;

const savedKeySchema = z.object({ key: z.uuid(), list: z.string(), at: z.number() });

// The same dishes in the same numbers, whatever order they were added in
const fingerprint = (lines: readonly SavedLine[]) =>
  lines
    .map((line) => `${line.quantity}x${lineKey(line)}`)
    .sort()
    .join("|");

// One key per order the guest means to send. Stored before sending and forgotten only on success,
// so sending the same list again after a lost answer, or even a reload, is recognised by the API.
// A changed list is a different order and gets a new key.
export function sendKeyFor(saved: string | null, lines: readonly SavedLine[], now: number, newKey: () => string) {
  const list = fingerprint(lines);
  const last = parse(saved);
  const isRetry = last !== undefined && last.list === list && now - last.at < MAX_AGE_MS;
  const { key, at } = isRetry ? last : { key: newKey(), at: now };
  return { key, toSave: JSON.stringify({ key, list, at }) };
}

function parse(saved: string | null) {
  try {
    return savedKeySchema.safeParse(JSON.parse(saved ?? "null")).data;
  } catch {
    return undefined;
  }
}

// crypto.randomUUID() exists only on https pages; this one also works on http in the local network
export function randomUUID(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // The version (4) and variant bits that make it a valid UUID
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}
