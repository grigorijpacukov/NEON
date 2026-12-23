-- Restrict profile row visibility to the account owner and people with an existing NEON relationship.
-- Profile discovery remains available through the narrowly scoped, authenticated RPCs below.

create or replace function public.neon_can_view_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select auth.uid() is not null and (
    p_profile_id = auth.uid()
    or exists (
      select 1 from public.contacts c
      where c.user_id = auth.uid() and c.contact_id = p_profile_id
    )
    or exists (
      select 1 from public.messages m
      where (m.sender_id = auth.uid() and m.recipient_id = p_profile_id)
         or (m.recipient_id = auth.uid() and m.sender_id = p_profile_id)
    )
    or exists (
      select 1 from public.stories s
      where s.user_id = p_profile_id and s.expires_at > now()
    )
    or exists (
      select 1
      from public.chat_group_members mine
      join public.chat_group_members theirs on theirs.group_id = mine.group_id
      where mine.user_id = auth.uid() and theirs.user_id = p_profile_id
    )
  );
$$;

revoke all on function public.neon_can_view_profile(uuid) from public;
grant execute on function public.neon_can_view_profile(uuid) to authenticated;

create or replace function public.neon_get_profiles(p_ids uuid[])
returns table (
  id uuid,
  display_name text,
  neon_id text,
  avatar_url text,
  status_text text,
  last_seen_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if coalesce(array_length(p_ids, 1), 0) > 100 then
    raise exception 'Too many profile IDs requested';
  end if;
  return query
    select p.id, p.display_name, p.neon_id, p.avatar_url, p.status_text, p.last_seen_at
    from public.profiles p
    where p.id = any(coalesce(p_ids, array[]::uuid[]))
      and public.neon_can_view_profile(p.id)
    limit 100;
end;
$$;

revoke all on function public.neon_get_profiles(uuid[]) from public;
grant execute on function public.neon_get_profiles(uuid[]) to authenticated;

create or replace function public.neon_search_profiles(p_query text)
returns table (
  id uuid,
  display_name text,
  neon_id text,
  avatar_url text,
  status_text text,
  last_seen_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_query text := lower(btrim(coalesce(p_query, '')));
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if v_query !~ '^[a-z0-9_]{2,24}$' then
    raise exception 'Enter a valid NEON ID';
  end if;
  return query
    select p.id, p.display_name, p.neon_id, p.avatar_url, p.status_text, p.last_seen_at
    from public.profiles p
    where lower(p.neon_id) like ('@' || v_query || '%')
      and p.id <> auth.uid()
    order by p.neon_id
    limit 30;
end;
$$;

revoke all on function public.neon_search_profiles(text) from public;
grant execute on function public.neon_search_profiles(text) to authenticated;

drop policy if exists "Profiles visible to authenticated" on public.profiles;
create policy "Profiles visible to related users"
on public.profiles
for select
to authenticated
using (public.neon_can_view_profile(id));
