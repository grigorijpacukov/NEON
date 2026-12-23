-- Phase 2: enforce owner-only direct profile reads after the new frontend is deployed.
-- Keep legacy columns temporarily for rollback; Phase 3 removes them after two-account tests.

begin;
drop policy if exists "Profiles visible to authenticated" on public.profiles;
drop policy if exists "Profiles visible to related users" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

-- The current client uses neon_get_public_profiles and neon_search_profiles.
-- Remove the legacy SECURITY DEFINER RPC that exposed status_text and last_seen_at.
drop function if exists public.neon_get_profiles(uuid[], text);
commit;
