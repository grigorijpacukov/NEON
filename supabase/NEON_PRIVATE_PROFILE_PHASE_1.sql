-- NEON privacy rollout, phase 1: prepare private profile storage and safe public-profile RPCs.
-- Apply this script BEFORE deploying the matching app.js.
-- This phase is backward-compatible: legacy profile columns and existing profile SELECT policy remain temporarily.
-- Project: jqxaqqikervjyvizfnmn

begin;

create table if not exists public.profile_private (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status_text text not null default '',
  last_seen_at timestamptz
);

alter table public.profile_private enable row level security;

drop policy if exists "Users read own private profile" on public.profile_private;
create policy "Users read own private profile"
  on public.profile_private for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users update own private profile" on public.profile_private;
create policy "Users update own private profile"
  on public.profile_private for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on table public.profile_private from anon, authenticated;
grant select, update on table public.profile_private to authenticated;

insert into public.profile_private (user_id, status_text, last_seen_at)
select id, coalesce(status_text, ''), last_seen_at
from public.profiles
on conflict (user_id) do update
set status_text = excluded.status_text,
    last_seen_at = coalesce(public.profile_private.last_seen_at, excluded.last_seen_at);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.profiles (id, display_name, neon_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'display_name', ''),
    nullif(lower(new.raw_user_meta_data ->> 'neon_id'), '')
  );

  insert into public.profile_private (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.neon_search_profiles(p_prefix text)
returns table (
  id uuid,
  display_name text,
  neon_id text,
  avatar_url text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_prefix text := lower(btrim(coalesce(p_prefix, '')));
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_prefix) < 3
     or length(v_prefix) > 25
     or v_prefix !~ '^@[a-z0-9_]{2,24}$' then
    return;
  end if;

  return query
    select p.id, p.display_name, p.neon_id, p.avatar_url
    from public.profiles p
    where p.id <> (select auth.uid())
      and lower(p.neon_id) like v_prefix || '%'
    order by p.neon_id
    limit 30;
end;
$function$;

create or replace function public.neon_get_public_profiles(p_user_ids uuid[])
returns table (
  id uuid,
  display_name text,
  neon_id text,
  avatar_url text
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_user_ids is null or cardinality(p_user_ids) = 0 then
    return;
  end if;

  if cardinality(p_user_ids) > 300 then
    raise exception 'Too many profile IDs' using errcode = '22023';
  end if;

  return query
    select p.id, p.display_name, p.neon_id, p.avatar_url
    from public.profiles p
    where p.id = any(p_user_ids)
      and p.id <> v_uid
      and (
        exists (
          select 1
          from public.contacts c
          where c.user_id = v_uid and c.contact_id = p.id
        )
        or exists (
          select 1
          from public.messages m
          where (m.sender_id = v_uid and m.recipient_id = p.id)
             or (m.sender_id = p.id and m.recipient_id = v_uid)
        )
      );
end;
$function$;

revoke all on function public.neon_search_profiles(text) from public, anon;
grant execute on function public.neon_search_profiles(text) to authenticated;

revoke all on function public.neon_get_public_profiles(uuid[]) from public, anon;
grant execute on function public.neon_get_public_profiles(uuid[]) to authenticated;

commit;
