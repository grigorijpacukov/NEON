-- Enforce the relationship-scoped profile visibility after clients use the scoped lookup RPCs.
drop policy if exists "Profiles visible to authenticated" on public.profiles;
create policy "Profiles visible to related users"
on public.profiles
for select
to authenticated
using (public.neon_can_view_profile(id));
