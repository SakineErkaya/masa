-- Written by hand: Prisma would drop the column and add a new one, losing its data.
-- The column now holds a storage key; the API builds the public address from it.
ALTER TABLE "MenuItem" RENAME COLUMN "imageUrl" TO "imageKey";
