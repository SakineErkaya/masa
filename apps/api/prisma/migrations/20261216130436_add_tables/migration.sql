-- CreateTable
CREATE TABLE "Table" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Table_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Table_restaurantId_position_idx" ON "Table"("restaurantId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Table_id_restaurantId_key" ON "Table"("id", "restaurantId");

-- CreateIndex
CREATE UNIQUE INDEX "Table_restaurantId_code_key" ON "Table"("restaurantId", "code");

-- AddForeignKey
ALTER TABLE "Table" ADD CONSTRAINT "Table_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written: rules the Prisma schema can't express
-- ---------------------------------------------------------------------------

-- Two active tables can't share a name; an archived one gives its name back
CREATE UNIQUE INDEX "Table_active_name_key" ON "Table"("restaurantId", "name") WHERE "archivedAt" IS NULL;

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "Table" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Table"
  USING ("restaurantId" = app_current_restaurant_id());
