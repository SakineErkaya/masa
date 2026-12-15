-- Row-level security: the database itself keeps each restaurant's rows apart,
-- as a second line of defense behind the restaurantId filters in the code.
--
-- Roles (cluster-wide, so created only if missing). They start without LOGIN and
-- without a password: `pnpm db:roles` sets those from .env, so no secret lives in git.
--   masa_app    : request traffic; subject to RLS (not superuser, not BYPASSRLS)
--   masa_system : cross-restaurant flows (sign-up, login, token refresh); bypasses RLS
-- Migrations keep running as the owner role from DATABASE_URL.
DO $$
BEGIN
  CREATE ROLE masa_app NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE ROLE masa_system NOLOGIN BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Data access only (no DDL, no TRUNCATE), now and for tables future migrations create
GRANT USAGE ON SCHEMA public TO masa_app, masa_system;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO masa_app, masa_system;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO masa_app, masa_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO masa_app, masa_system;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO masa_app, masa_system;
-- Migration history is the owner's business. The table is missing in Prisma's
-- shadow database (used by `migrate dev` to check migrations), hence the guard.
DO $$
BEGIN
  IF to_regclass('"_prisma_migrations"') IS NOT NULL THEN
    REVOKE ALL ON "_prisma_migrations" FROM masa_app, masa_system;
  END IF;
END $$;

-- The current restaurant comes from a transaction-local setting the API sets per query:
--   SELECT set_config('app.restaurant_id', '<uuid>', true)
-- Unset means NULL (or '' after an earlier transaction on the same connection, hence NULLIF):
-- the comparison is then never true, so a query without a restaurant sees and changes nothing.
CREATE FUNCTION app_current_restaurant_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT NULLIF(current_setting('app.restaurant_id', true), '')::uuid $$;

-- One policy per table, for every command. Without WITH CHECK, USING also checks
-- written rows, so a row can't be inserted or moved into another restaurant either.
ALTER TABLE "Restaurant" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Restaurant"
  USING ("id" = app_current_restaurant_id());

ALTER TABLE "Membership" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "Membership"
  USING ("restaurantId" = app_current_restaurant_id());

ALTER TABLE "RefreshToken" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "RefreshToken"
  USING ("restaurantId" = app_current_restaurant_id());

-- "User" stays global on purpose: one person can work in several restaurants.
