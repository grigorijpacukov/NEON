-- NEON security verification queries (read-only).
-- Run after staged migrations in staging, or use selectively for production inspection.
-- These statements do not change data or schema.

-- 1) RLS status for NEON and Realtime tables.
select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled, c.relforcerowsecurity as force_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where (n.nspname = 'public' and c.relname in
       ('profiles','profile_private','messages','contacts','call_signals'))
   or (n.nspname = 'realtime' and c.relname = 'messages')
order by 1,2;

-- 2) Active policies for NEON tables and Storage / Realtime.
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public','storage','realtime')
order by schemaname, tablename, policyname;

-- 3) Table-level grants on public tables.
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon','authenticated')
order by table_name, grantee, privilege_type;

-- 4) Column-level grants. Important: table-level REVOKE does not remove these.
select table_name, column_name, grantee, privilege_type
from information_schema.column_privileges
where table_schema = 'public'
  and grantee in ('anon','authenticated')
order by table_name, column_name, grantee, privilege_type;

-- 5) Default privileges for future public-schema objects.
select d.defaclrole::regrole as object_owner,
       d.defaclobjtype as object_type,
       coalesce(r.rolname, 'PUBLIC') as grantee,
       x.privilege_type
from pg_default_acl d
cross join lateral aclexplode(d.defaclacl) x
left join pg_roles r on r.oid = x.grantee
where d.defaclnamespace = 'public'::regnamespace
  and d.defaclobjtype in ('r','S','f')
order by 1,2,3,4;

-- 6) SECURITY DEFINER functions and effective ACLs in NEON schemas.
select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       coalesce(array_to_string(p.proacl, ', '), 'default ACL') as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public','neon_private')
order by 1,2;

-- 7) Prefix-search index, private rate limiter, and function access.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'profiles'
  and indexname = 'profiles_neon_id_prefix_idx';

select n.nspname as schema_name, c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       coalesce(array_to_string(c.relacl, ', '), 'default ACL') as acl
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'neon_private'
  and c.relname = 'profile_search_rate_limits';

select has_schema_privilege('anon', 'neon_private', 'USAGE') as anon_schema_usage,
       has_schema_privilege('authenticated', 'neon_private', 'USAGE') as authenticated_schema_usage,
       (has_table_privilege('anon', 'neon_private.profile_search_rate_limits', 'SELECT')
        or has_table_privilege('anon', 'neon_private.profile_search_rate_limits', 'INSERT')
        or has_table_privilege('anon', 'neon_private.profile_search_rate_limits', 'UPDATE')
        or has_table_privilege('anon', 'neon_private.profile_search_rate_limits', 'DELETE')) as anon_table_access,
       (has_table_privilege('authenticated', 'neon_private.profile_search_rate_limits', 'SELECT')
        or has_table_privilege('authenticated', 'neon_private.profile_search_rate_limits', 'INSERT')
        or has_table_privilege('authenticated', 'neon_private.profile_search_rate_limits', 'UPDATE')
        or has_table_privilege('authenticated', 'neon_private.profile_search_rate_limits', 'DELETE')) as authenticated_table_access;

select has_function_privilege('anon', 'public.neon_search_profiles(text)', 'EXECUTE') as anon_can_search,
       has_function_privilege('authenticated', 'public.neon_search_profiles(text)', 'EXECUTE') as authenticated_can_search,
       has_function_privilege('anon', 'public.neon_get_public_profiles(uuid[])', 'EXECUTE') as anon_can_get_profiles,
       has_function_privilege('authenticated', 'public.neon_get_public_profiles(uuid[])', 'EXECUTE') as authenticated_can_get_profiles;

-- 8) Storage bucket visibility and restrictions.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('neon-avatars','neon-chat-files')
order by id;

-- Manual Dashboard check still required:
-- Supabase Dashboard > Realtime > Settings > Allow public access must be OFF.
