import { randomInt } from "node:crypto";

// Ten guesses at 10.000 codes: a 1 in 1.000 chance per sitting, while a mistyping table
// still has room. Past it, a new phone's order simply waits for staff approval.
export const MAX_FAILED_JOIN_ATTEMPTS = 10;

// randomInt, not Math.random: the next code must not be predictable from earlier ones
export function newJoinCode(): string {
  return String(randomInt(10_000)).padStart(4, "0");
}

export type JoinResult = "ADMITTED" | "WRONG_CODE" | "LOCKED";

// Locked wins over a right guess, otherwise the limit would only slow an attacker down
export function tryJoin(check: { joinCode: string; failedJoinAttempts: number }, guess: string): JoinResult {
  if (check.failedJoinAttempts >= MAX_FAILED_JOIN_ATTEMPTS) return "LOCKED";
  return guess === check.joinCode ? "ADMITTED" : "WRONG_CODE";
}
