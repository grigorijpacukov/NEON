-- NEON privacy rollout, phase 1: prepare private profile storage and safe public-profile RPCs.
-- Apply this script BEFORE deploying the matching app.js.
-- This phase is backward-compatible: legacy profile columns and existing profile SELECT policy remain temporarily.
-- Project: jqxaqqikervjyvizfnmn

begin;

-- Keep profile search from becoming an unrestricted account-enumeration endpoint.
-- The table is private and is writable only by the SECURITY DEFINER RPC below.
create schema if not exists neon_private;
revoke all on schema neon_private from public, anon, authenticated;

create table if not exists neon_private.profile_search_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count between 1 and 11)
);
alter table neon_private.profile_search_rate_limits enable row level security;
revoke all on table neon_private.profile_search_rate_limits from public, anon, authenticated;

-- Support literal prefix matching (including underscores) without scanning every profile.
create index if not exists profiles_neon_id_prefix_idx
  on public.profiles (lower(neon_id) text_pattern_ops)
  where neon_id is not null;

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
on conflict (user_id) do nothing;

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
  v_uid uuid := (select auth.uid());
  v_prefix text := lower(btrim(coalesce(p_prefix, '')));
  v_now timestamptz := clock_timestamp();
  v_request_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if length(v_prefix) < 3
     or length(v_prefix) > 25
     or v_prefix !~ '^@[a-z0-9_]{2,24}$' then
    return;
  end if;

  insert into neon_private.profile_search_rate_limits(user_id, window_started_at, request_count)
  values (v_uid, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case
          when neon_private.profile_search_rate_limits.window_started_at <= v_now - interval '1 minute' then v_now
          else neon_private.profile_search_rate_limits.window_started_at end,
        request_count = case
          when neon_private.profile_search_rate_limits.window_started_at <= v_now - interval '1 minute' then 1
          else neon_private.profile_search_rate_limits.request_count + 1 end
  returning request_count into v_request_count;

  if v_request_count > 10 then
    raise exception 'Profile search rate limit exceeded. Try again shortly.' using errcode = 'P0001';
  end if;

  return query
    select p.id, p.display_name, p.neon_id, p.avatar_url
    from public.profiles p
    where p.id <> v_uid
      and lower(p.neon_id) like replace(v_prefix, '_', E'\\_') || '%' escape E'\\'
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
