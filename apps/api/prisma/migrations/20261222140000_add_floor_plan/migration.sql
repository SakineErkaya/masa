-- CreateEnum
CREATE TYPE "TableShape" AS ENUM ('RECT', 'ROUND');

-- AlterTable
ALTER TABLE "Table" ADD COLUMN     "areaId" UUID,
ADD COLUMN     "h" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "seats" INTEGER NOT NULL DEFAULT 4,
ADD COLUMN     "shape" "TableShape" NOT NULL DEFAULT 'RECT',
ADD COLUMN     "w" INTEGER NOT NULL DEFAULT 2,
ADD COLUMN     "x" INTEGER,
ADD COLUMN     "y" INTEGER;

-- CreateTable
CREATE TABLE "Area" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Area_restaurantId_position_idx" ON "Area"("restaurantId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Area_id_restaurantId_key" ON "Area"("id", "restaurantId");

-- CreateIndex
CREATE INDEX "Table_areaId_idx" ON "Table"("areaId");

-- AddForeignKey
ALTER TABLE "Area" ADD CONSTRAINT "Area_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Table" ADD CONSTRAINT "Table_areaId_restaurantId_fkey" FOREIGN KEY ("areaId", "restaurantId") REFERENCES "Area"("id", "restaurantId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Hand-written: rules the Prisma schema can't express
-- ---------------------------------------------------------------------------

-- Two active areas can't share a name; an archived one gives its name back
CREATE UNIQUE INDEX "Area_active_name_key" ON "Area"("restaurantId", "name") WHERE "archivedAt" IS NULL;

-- A table is either off the plan (no x, no y) or on it, inside an area and inside the grid.
-- The grid size must match GRID_COLUMNS × GRID_ROWS and MAX_TABLE_CELLS in @repo/shared/floor.
ALTER TABLE "Table" ADD CONSTRAINT "Table_placement_check" CHECK (("x" IS NULL) = ("y" IS NULL));
ALTER TABLE "Table" ADD CONSTRAINT "Table_placed_in_area_check" CHECK ("x" IS NULL OR "areaId" IS NOT NULL);
ALTER TABLE "Table" ADD CONSTRAINT "Table_size_check" CHECK ("w" BETWEEN 1 AND 6 AND "h" BETWEEN 1 AND 6);
ALTER TABLE "Table" ADD CONSTRAINT "Table_inside_grid_check"
  CHECK ("x" IS NULL OR ("x" >= 0 AND "y" >= 0 AND "x" + "w" <= 24 AND "y" + "h" <= 16));
ALTER TABLE "Table" ADD CONSTRAINT "Table_seats_check" CHECK ("seats" BETWEEN 1 AND 30);

-- No two placed tables of one area overlap. Half-open ranges [x, x+w): tables that only touch
-- are fine. Deferred to commit, so a save that swaps two tables isn't refused halfway through.
-- btree_gist lets the GiST index compare plain uuid columns with "=". It is a trusted extension.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Table" ADD CONSTRAINT "Table_no_overlap" EXCLUDE USING gist (
  "areaId" WITH =,
  int4range("x", "x" + "w") WITH &&,
  int4range("y", "y" + "h") WITH &&
) WHERE ("x" IS NOT NULL AND "archivedAt" IS NULL) DEFERRABLE INITIALLY DEFERRED;

-- Row-level security, same policy as the other tenant tables (see add_row_level_security)
ALTER TABLE "Area" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Area"
  USING ("restaurantId" = app_current_restaurant_id());
