-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('ORDER_PLACED', 'ORDER_ACCEPTED', 'ORDER_REJECTED', 'ITEMS_STATUS_CHANGED', 'CHECK_OPENED', 'CHECK_CLOSED');

-- CreateTable
CREATE TABLE "Event" (
    "restaurantId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" "EventType" NOT NULL,
    "tableId" UUID,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("restaurantId","seq")
);

-- CreateTable
CREATE TABLE "EventCounter" (
    "restaurantId" UUID NOT NULL,
    "lastSeq" INTEGER NOT NULL,

    CONSTRAINT "EventCounter_pkey" PRIMARY KEY ("restaurantId")
);

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventCounter" ADD CONSTRAINT "EventCounter_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Numbers start at 1; 0 is what a screen that has seen nothing yet asks "after"
ALTER TABLE "Event" ADD CONSTRAINT "Event_seq_check" CHECK ("seq" >= 1);
ALTER TABLE "EventCounter" ADD CONSTRAINT "EventCounter_lastSeq_check" CHECK ("lastSeq" >= 1);

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "Event" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Event"
  USING ("restaurantId" = app_current_restaurant_id());
ALTER TABLE "EventCounter" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "EventCounter"
  USING ("restaurantId" = app_current_restaurant_id());
