-- CreateEnum
CREATE TYPE "Station" AS ENUM ('HOT', 'COLD', 'BAR');

-- CreateEnum
CREATE TYPE "Allergen" AS ENUM ('GLUTEN', 'CRUSTACEANS', 'EGGS', 'FISH', 'PEANUTS', 'SOYBEANS', 'MILK', 'NUTS', 'CELERY', 'MUSTARD', 'SESAME', 'SULPHITES', 'LUPIN', 'MOLLUSCS');

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItem" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceKurus" INTEGER NOT NULL,
    "vatRate" INTEGER NOT NULL,
    "station" "Station" NOT NULL,
    "allergens" "Allergen"[] DEFAULT ARRAY[]::"Allergen"[],
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "imageUrl" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceHistory" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "menuItemId" UUID NOT NULL,
    "priceKurus" INTEGER NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validTo" TIMESTAMP(3),

    CONSTRAINT "PriceHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Category_restaurantId_position_idx" ON "Category"("restaurantId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Category_id_restaurantId_key" ON "Category"("id", "restaurantId");

-- CreateIndex
CREATE INDEX "MenuItem_restaurantId_categoryId_position_idx" ON "MenuItem"("restaurantId", "categoryId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "MenuItem_id_restaurantId_key" ON "MenuItem"("id", "restaurantId");

-- CreateIndex
CREATE INDEX "PriceHistory_restaurantId_menuItemId_validFrom_idx" ON "PriceHistory"("restaurantId", "menuItemId", "validFrom");

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_categoryId_restaurantId_fkey" FOREIGN KEY ("categoryId", "restaurantId") REFERENCES "Category"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_menuItemId_restaurantId_fkey" FOREIGN KEY ("menuItemId", "restaurantId") REFERENCES "MenuItem"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written: rules the Prisma schema can't express
-- ---------------------------------------------------------------------------

-- Money is integer kuruş and never negative; VAT is one of Turkey's rates
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_priceKurus_check" CHECK ("priceKurus" >= 0);
ALTER TABLE "MenuItem" ADD CONSTRAINT "MenuItem_vatRate_check" CHECK ("vatRate" IN (0, 1, 10, 20));
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_priceKurus_check" CHECK ("priceKurus" >= 0);
ALTER TABLE "PriceHistory" ADD CONSTRAINT "PriceHistory_range_check" CHECK ("validTo" IS NULL OR "validTo" > "validFrom");

-- At most one current (open-ended) price per item
CREATE UNIQUE INDEX "PriceHistory_one_current_per_item" ON "PriceHistory"("menuItemId") WHERE "validTo" IS NULL;

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "Category" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Category"
  USING ("restaurantId" = app_current_restaurant_id());

ALTER TABLE "MenuItem" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "MenuItem"
  USING ("restaurantId" = app_current_restaurant_id());

ALTER TABLE "PriceHistory" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "PriceHistory"
  USING ("restaurantId" = app_current_restaurant_id());
