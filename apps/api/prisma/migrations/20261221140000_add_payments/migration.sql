-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EventType" ADD VALUE 'PAYMENT_RECORDED';
ALTER TYPE "EventType" ADD VALUE 'PAYMENT_VOIDED';

-- AlterTable
ALTER TABLE "Check" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Payment" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "checkId" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amountKurus" INTEGER NOT NULL,
    "tenderedKurus" INTEGER,
    "idempotencyKey" UUID NOT NULL,
    "takenById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedAt" TIMESTAMP(3),
    "voidedById" UUID,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "orderItemId" UUID NOT NULL,
    "amountKurus" INTEGER NOT NULL,
    "parts" INTEGER NOT NULL DEFAULT 1,
    "count" INTEGER NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Payment_restaurantId_checkId_idx" ON "Payment"("restaurantId", "checkId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_id_restaurantId_key" ON "Payment"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_checkId_idempotencyKey_key" ON "Payment"("checkId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "PaymentAllocation_restaurantId_paymentId_idx" ON "PaymentAllocation"("restaurantId", "paymentId");

-- CreateIndex
CREATE INDEX "PaymentAllocation_restaurantId_orderItemId_idx" ON "PaymentAllocation"("restaurantId", "orderItemId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_id_restaurantId_key" ON "OrderItem"("id", "restaurantId");

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_checkId_restaurantId_fkey" FOREIGN KEY ("checkId", "restaurantId") REFERENCES "Check"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_takenById_fkey" FOREIGN KEY ("takenById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_paymentId_restaurantId_fkey" FOREIGN KEY ("paymentId", "restaurantId") REFERENCES "Payment"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_orderItemId_restaurantId_fkey" FOREIGN KEY ("orderItemId", "restaurantId") REFERENCES "OrderItem"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amountKurus_check" CHECK ("amountKurus" > 0);
-- Cash handed over is never less than what it pays; the change is the difference
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenderedKurus_check" CHECK ("tenderedKurus" IS NULL OR "tenderedKurus" >= "amountKurus");
-- Only cash has a tendered amount
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tendered_cash_check" CHECK ("tenderedKurus" IS NULL OR "method" = 'CASH');
-- Who voided may be lost when the user is deleted (SET NULL), the time is not
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_voided_check" CHECK ("voidedById" IS NULL OR "voidedAt" IS NOT NULL);
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_amountKurus_check" CHECK ("amountKurus" >= 0);
-- Whole portions (parts = 1) or count of parts of one portion split into 2..10
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_share_check" CHECK ("parts" BETWEEN 1 AND 10 AND "count" >= 1 AND ("parts" = 1 OR "count" < "parts"));

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "Payment" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Payment"
  USING ("restaurantId" = app_current_restaurant_id());
ALTER TABLE "PaymentAllocation" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "PaymentAllocation"
  USING ("restaurantId" = app_current_restaurant_id());
