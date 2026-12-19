-- NEON privacy rollout, phase 2: enforce private profile access.
-- Apply ONLY after phase 1 is applied AND the updated frontend is deployed/refreshed.
-- Existing status and last-seen values were copied to profile_private in phase 1.
-- Project: jqxaqqikervjyvizfnmn

begin;

drop policy if exists "Profiles visible to authenticated" on public.profiles;
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users create own profile" on public.profiles;

revoke all on table public.profiles from anon, authenticated;
revoke select (id, display_name, neon_id, created_at, avatar_url)
  on table public.profiles from anon, authenticated;
revoke update (display_name, avatar_url)
  on table public.profiles from anon, authenticated;

grant select (id, display_name, neon_id, created_at, avatar_url)
  on table public.profiles to authenticated;
grant update (display_name, avatar_url)
  on table public.profiles to authenticated;

alter table public.profiles
  drop column if exists status_text,
  drop column if exists last_seen_at;

commit;
