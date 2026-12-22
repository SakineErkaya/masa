import { PAIRING_CODE_LENGTH } from "@repo/shared/device";

const HALF = PAIRING_CODE_LENGTH / 2;

// What the field shows while typing: digits only, in two groups like on the panel ("4821 7730")
export function formatCode(typed: string): string {
  const digits = typed.replace(/\D/g, "").slice(0, PAIRING_CODE_LENGTH);
  return digits.length > HALF ? `${digits.slice(0, HALF)} ${digits.slice(HALF)}` : digits;
}

export const isComplete = (formatted: string) => formatted.replace(/\D/g, "").length === PAIRING_CODE_LENGTH;
