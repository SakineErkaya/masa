-- CreateEnum
CREATE TYPE "WaiterCallReason" AS ENUM ('WAITER', 'BILL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EventType" ADD VALUE 'WAITER_CALLED';
ALTER TYPE "EventType" ADD VALUE 'WAITER_CALL_RESOLVED';

-- CreateTable
CREATE TABLE "WaiterCall" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "tableId" UUID NOT NULL,
    "guestSessionId" UUID NOT NULL,
    "reason" "WaiterCallReason" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedById" UUID,

    CONSTRAINT "WaiterCall_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WaiterCall_restaurantId_resolvedAt_idx" ON "WaiterCall"("restaurantId", "resolvedAt");

-- AddForeignKey
ALTER TABLE "WaiterCall" ADD CONSTRAINT "WaiterCall_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiterCall" ADD CONSTRAINT "WaiterCall_tableId_restaurantId_fkey" FOREIGN KEY ("tableId", "restaurantId") REFERENCES "Table"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiterCall" ADD CONSTRAINT "WaiterCall_guestSessionId_restaurantId_fkey" FOREIGN KEY ("guestSessionId", "restaurantId") REFERENCES "GuestSession"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaiterCall" ADD CONSTRAINT "WaiterCall_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One open call per table: a second tap finds the open one (INSERT ... ON CONFLICT, see
-- WaiterCallsService), so two phones at the same table can't ring twice
CREATE UNIQUE INDEX "WaiterCall_one_open_per_table" ON "WaiterCall"("tableId") WHERE "resolvedAt" IS NULL;

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "WaiterCall" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "WaiterCall"
  USING ("restaurantId" = app_current_restaurant_id());
