-- NEON security phase 7: least-privilege defaults for future objects in public.
-- This changes DEFAULT privileges only; it does not modify existing tables or functions.
-- Apply before other staged migrations when possible.
begin;

-- Supabase project catalog currently has public-schema defaults for both owners.
-- Tables created by supabase_admin otherwise grant broad privileges to API roles.
alter default privileges for role supabase_admin in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;

-- Do not automatically expose sequence access to API roles.
alter default privileges for role supabase_admin in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;

-- New functions must receive explicit EXECUTE grants in each migration.
alter default privileges for role supabase_admin in schema public
  revoke execute on functions from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

commit;
