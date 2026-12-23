-- Phase 1: create owner-only private profile storage and safe public lookup RPCs.
-- Backward compatible: legacy profile columns and broad SELECT policy remain until Phase 2,
-- after the updated frontend is deployed and verified.

begin;

create schema if not exists neon_private;
revoke all on schema neon_private from public, anon, authenticated;

create table if not exists neon_private.profile_search_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count between 1 and 11)
);
alter table neon_private.profile_search_rate_limits enable row level security;
revoke all on table neon_private.profile_search_rate_limits from public, anon, authenticated;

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
returns table (id uuid, display_name text, neon_id text, avatar_url text)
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
  if length(v_prefix) < 3 or length(v_prefix) > 25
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
    raise exception 'Profile search rate limit exceeded. Try again shortly' using errcode = 'P0001';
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
returns table (id uuid, display_name text, neon_id text, avatar_url text)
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
      and (
        p.id = v_uid
        or exists (select 1 from public.contacts c where c.user_id = v_uid and c.contact_id = p.id)
        or exists (
          select 1 from public.messages m
          where (m.sender_id = v_uid and m.recipient_id = p.id)
             or (m.sender_id = p.id and m.recipient_id = v_uid)
        )
        or exists (select 1 from public.stories s where s.user_id = p.id and s.expires_at > now())
        or exists (
          select 1
          from public.chat_group_members mine
          join public.chat_group_members theirs on theirs.group_id = mine.group_id
          where mine.user_id = v_uid and theirs.user_id = p.id
        )
      );
end;
$function$;

revoke all on function public.neon_search_profiles(text) from public, anon;
grant execute on function public.neon_search_profiles(text) to authenticated;
revoke all on function public.neon_get_public_profiles(uuid[]) from public, anon;
grant execute on function public.neon_get_public_profiles(uuid[]) to authenticated;

drop function if exists public.neon_find_by_phone(text);
create function public.neon_find_by_phone(p_phone text)
returns table (id uuid, display_name text, neon_id text, avatar_url text)
language plpgsql
security definer
set search_path = public, auth
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if p_phone !~ '^\\+[1-9][0-9]{7,14}$' then
    raise exception 'Enter a full phone number in international format';
  end if;
  delete from public.phone_search_limits
    where searched_at < now() - interval '1 day';
  if (
    select count(*) from public.phone_search_limits l
    where l.user_id = v_uid and l.searched_at > now() - interval '1 minute'
  ) >= 15 then
    raise exception 'Too many searches. Try again in a minute';
  end if;
  insert into public.phone_search_limits(user_id) values (v_uid);
  return query
    select p.id, p.display_name, p.neon_id, p.avatar_url
    from public.phone_directory d
    join public.profiles p on p.id = d.user_id
    where d.phone_e164 = p_phone and d.discoverable = true and d.user_id <> v_uid
    limit 1;
end;
$function$;
revoke all on function public.neon_find_by_phone(text) from public, anon;
grant execute on function public.neon_find_by_phone(text) to authenticated;

commit;
