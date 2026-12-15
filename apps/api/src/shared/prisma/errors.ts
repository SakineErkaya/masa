import { Prisma } from "../../generated/prisma/client";

// P2002: unique constraint violation (e.g. duplicate email or slug)
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

// P2025: the row to update/delete doesn't exist (or RLS hides it: another restaurant's row)
export function isNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}
