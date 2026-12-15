-- CreateTable
CREATE TABLE "ModifierGroup" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "minSelect" INTEGER NOT NULL DEFAULT 0,
    "maxSelect" INTEGER NOT NULL DEFAULT 1,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModifierGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Modifier" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "priceDeltaKurus" INTEGER NOT NULL DEFAULT 0,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Modifier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MenuItemModifierGroup" (
    "restaurantId" UUID NOT NULL,
    "menuItemId" UUID NOT NULL,
    "groupId" UUID NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MenuItemModifierGroup_pkey" PRIMARY KEY ("menuItemId","groupId")
);

-- CreateIndex
CREATE INDEX "ModifierGroup_restaurantId_position_idx" ON "ModifierGroup"("restaurantId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "ModifierGroup_id_restaurantId_key" ON "ModifierGroup"("id", "restaurantId");

-- CreateIndex
CREATE INDEX "Modifier_restaurantId_groupId_position_idx" ON "Modifier"("restaurantId", "groupId", "position");

-- CreateIndex
CREATE INDEX "MenuItemModifierGroup_restaurantId_groupId_idx" ON "MenuItemModifierGroup"("restaurantId", "groupId");

-- AddForeignKey
ALTER TABLE "ModifierGroup" ADD CONSTRAINT "ModifierGroup_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Modifier" ADD CONSTRAINT "Modifier_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Modifier" ADD CONSTRAINT "Modifier_groupId_restaurantId_fkey" FOREIGN KEY ("groupId", "restaurantId") REFERENCES "ModifierGroup"("id", "restaurantId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_menuItemId_restaurantId_fkey" FOREIGN KEY ("menuItemId", "restaurantId") REFERENCES "MenuItem"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MenuItemModifierGroup" ADD CONSTRAINT "MenuItemModifierGroup_groupId_restaurantId_fkey" FOREIGN KEY ("groupId", "restaurantId") REFERENCES "ModifierGroup"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written: rules the Prisma schema can't express
-- ---------------------------------------------------------------------------

-- A group asks for between minSelect and maxSelect choices; minSelect >= 1 means required
ALTER TABLE "ModifierGroup" ADD CONSTRAINT "ModifierGroup_select_range_check"
  CHECK ("minSelect" >= 0 AND "maxSelect" >= 1 AND "maxSelect" >= "minSelect");

-- Money is integer kuruş; a choice can add to the price but never take away
ALTER TABLE "Modifier" ADD CONSTRAINT "Modifier_priceDeltaKurus_check" CHECK ("priceDeltaKurus" >= 0);

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "ModifierGroup" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "ModifierGroup"
  USING ("restaurantId" = app_current_restaurant_id());

ALTER TABLE "Modifier" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Modifier"
  USING ("restaurantId" = app_current_restaurant_id());

ALTER TABLE "MenuItemModifierGroup" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "MenuItemModifierGroup"
  USING ("restaurantId" = app_current_restaurant_id());
