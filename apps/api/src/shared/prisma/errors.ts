import { Prisma } from "../../generated/prisma/client";

// P2002: unique constraint violation (e.g. duplicate email or slug)
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
