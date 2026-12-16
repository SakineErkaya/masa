-- CreateEnum
CREATE TYPE "CheckStatus" AS ENUM ('OPEN', 'CLOSED', 'VOID');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "OrderItemStatus" AS ENUM ('NEW', 'FIRED', 'READY', 'SERVED', 'VOID');

-- CreateTable
CREATE TABLE "Check" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "tableId" UUID NOT NULL,
    "status" "CheckStatus" NOT NULL DEFAULT 'OPEN',
    "joinCode" CHAR(4) NOT NULL,
    "failedJoinAttempts" INTEGER NOT NULL DEFAULT 0,
    "openedById" UUID,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "Check_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GuestSession" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "tableId" UUID NOT NULL,
    "checkId" UUID,
    "tokenHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuestSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "tableId" UUID NOT NULL,
    "checkId" UUID,
    "guestSessionId" UUID NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "menuItemId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "unitPriceKurus" INTEGER NOT NULL,
    "vatRate" INTEGER NOT NULL,
    "station" "Station" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "modifiers" JSONB NOT NULL DEFAULT '[]',
    "status" "OrderItemStatus" NOT NULL DEFAULT 'NEW',
    "position" INTEGER NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Check_restaurantId_tableId_openedAt_idx" ON "Check"("restaurantId", "tableId", "openedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Check_id_restaurantId_key" ON "Check"("id", "restaurantId");

-- CreateIndex
CREATE INDEX "GuestSession_restaurantId_checkId_idx" ON "GuestSession"("restaurantId", "checkId");

-- CreateIndex
CREATE UNIQUE INDEX "GuestSession_id_restaurantId_key" ON "GuestSession"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "GuestSession_restaurantId_tokenHash_key" ON "GuestSession"("restaurantId", "tokenHash");

-- CreateIndex
CREATE INDEX "Order_restaurantId_status_createdAt_idx" ON "Order"("restaurantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Order_restaurantId_checkId_idx" ON "Order"("restaurantId", "checkId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_id_restaurantId_key" ON "Order"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "Order_guestSessionId_idempotencyKey_key" ON "Order"("guestSessionId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "OrderItem_restaurantId_orderId_position_idx" ON "OrderItem"("restaurantId", "orderId", "position");

-- CreateIndex
CREATE INDEX "OrderItem_restaurantId_station_status_idx" ON "OrderItem"("restaurantId", "station", "status");

-- AddForeignKey
ALTER TABLE "Check" ADD CONSTRAINT "Check_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Check" ADD CONSTRAINT "Check_tableId_restaurantId_fkey" FOREIGN KEY ("tableId", "restaurantId") REFERENCES "Table"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Check" ADD CONSTRAINT "Check_openedById_fkey" FOREIGN KEY ("openedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_tableId_restaurantId_fkey" FOREIGN KEY ("tableId", "restaurantId") REFERENCES "Table"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GuestSession" ADD CONSTRAINT "GuestSession_checkId_restaurantId_fkey" FOREIGN KEY ("checkId", "restaurantId") REFERENCES "Check"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_tableId_restaurantId_fkey" FOREIGN KEY ("tableId", "restaurantId") REFERENCES "Table"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_checkId_restaurantId_fkey" FOREIGN KEY ("checkId", "restaurantId") REFERENCES "Check"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_guestSessionId_restaurantId_fkey" FOREIGN KEY ("guestSessionId", "restaurantId") REFERENCES "GuestSession"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_restaurantId_fkey" FOREIGN KEY ("orderId", "restaurantId") REFERENCES "Order"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_menuItemId_restaurantId_fkey" FOREIGN KEY ("menuItemId", "restaurantId") REFERENCES "MenuItem"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written: rules the Prisma schema can't express
-- ---------------------------------------------------------------------------

-- One open check per table, even if two waiters approve at the same moment
CREATE UNIQUE INDEX "Check_open_table_key" ON "Check"("tableId") WHERE "status" = 'OPEN';
-- One order waiting for approval per phone: a fake guest can't flood the staff's screen
CREATE UNIQUE INDEX "Order_pending_session_key" ON "Order"("guestSessionId") WHERE "status" = 'PENDING';

ALTER TABLE "Check" ADD CONSTRAINT "Check_joinCode_check" CHECK ("joinCode" ~ '^[0-9]{4}$');
ALTER TABLE "Check" ADD CONSTRAINT "Check_closedAt_check" CHECK (("status" = 'OPEN') = ("closedAt" IS NULL));
-- An order is on a check exactly when it was accepted
ALTER TABLE "Order" ADD CONSTRAINT "Order_checkId_check" CHECK (("status" = 'ACCEPTED') = ("checkId" IS NOT NULL));
ALTER TABLE "Order" ADD CONSTRAINT "Order_decidedAt_check" CHECK (("status" = 'PENDING') = ("decidedAt" IS NULL));
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_unitPriceKurus_check" CHECK ("unitPriceKurus" >= 0);
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_vatRate_check" CHECK ("vatRate" IN (0, 1, 10, 20));
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_quantity_check" CHECK ("quantity" >= 1);

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "Check" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Check"
  USING ("restaurantId" = app_current_restaurant_id());
ALTER TABLE "GuestSession" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "GuestSession"
  USING ("restaurantId" = app_current_restaurant_id());
ALTER TABLE "Order" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Order"
  USING ("restaurantId" = app_current_restaurant_id());
ALTER TABLE "OrderItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "OrderItem"
  USING ("restaurantId" = app_current_restaurant_id());
