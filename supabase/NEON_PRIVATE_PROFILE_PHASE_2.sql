-- Phase 2: apply only after the updated frontend is deployed and verified.
-- Public profile data remains available through the scoped SECURITY DEFINER RPCs.

begin;
drop policy if exists "Profiles visible to authenticated" on public.profiles;
drop policy if exists "Profiles visible to related users" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

-- Remove the legacy SECURITY DEFINER RPC that exposed private profile columns.
drop function if exists public.neon_get_profiles(uuid[], text);

-- Private values have already been copied to public.profile_private in Phase 1.
alter table public.profiles drop column if exists status_text;
alter table public.profiles drop column if exists last_seen_at;
commit;
