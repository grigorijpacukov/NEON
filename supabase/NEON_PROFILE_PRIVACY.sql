-- NEON privacy controls: last-seen visibility and profile photo access.
begin;

alter table public.profile_private
  add column if not exists last_seen_visibility text not null default 'everyone'
    check (last_seen_visibility in ('everyone','contacts','nobody')),
  add column if not exists avatar_visibility text not null default 'everyone'
    check (avatar_visibility in ('everyone','contacts','nobody'));

create or replace function neon_private.can_view_profile_field(p_owner_id uuid, p_visibility text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select
    (select auth.uid()) = p_owner_id
    or p_visibility = 'everyone'
    or (
      p_visibility = 'contacts'
      and exists (
        select 1 from public.contacts c
        where c.user_id = p_owner_id
          and c.contact_id = (select auth.uid())
      )
    );
$function$;
revoke all on function neon_private.can_view_profile_field(uuid,text) from public, anon, authenticated;

drop function if exists public.neon_get_public_profiles(uuid[]);
create function public.neon_get_public_profiles(p_user_ids uuid[])
returns table (
  id uuid,
  display_name text,
  neon_id text,
  avatar_url text,
  last_seen_at timestamptz,
  can_view_presence boolean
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
  if p_user_ids is null or cardinality(p_user_ids) = 0 then return; end if;
  if cardinality(p_user_ids) > 300 then
    raise exception 'Too many profile IDs' using errcode = '22023';
  end if;

  return query
    select p.id, p.display_name, p.neon_id,
      case when neon_private.can_view_profile_field(p.id, pp.avatar_visibility) then p.avatar_url else null end,
      case when neon_private.can_view_profile_field(p.id, pp.last_seen_visibility) then pp.last_seen_at else null end,
      neon_private.can_view_profile_field(p.id, pp.last_seen_visibility)
    from public.profiles p
    left join public.profile_private pp on pp.user_id = p.id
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
          select 1 from public.chat_group_members mine
          join public.chat_group_members theirs on theirs.group_id = mine.group_id
          where mine.user_id = v_uid and theirs.user_id = p.id
        )
      );
end;
$function$;
revoke all on function public.neon_get_public_profiles(uuid[]) from public, anon;
grant execute on function public.neon_get_public_profiles(uuid[]) to authenticated;

drop function if exists public.neon_search_profiles(text);
create function public.neon_search_profiles(p_prefix text)
returns table (
  id uuid, display_name text, neon_id text, avatar_url text,
  last_seen_at timestamptz, can_view_presence boolean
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
  if length(v_prefix) < 3 or length(v_prefix) > 25
     or v_prefix !~ '^@[a-z0-9_]{2,24}$' then return; end if;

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
    select p.id, p.display_name, p.neon_id,
      case when neon_private.can_view_profile_field(p.id, pp.avatar_visibility) then p.avatar_url else null end,
      case when neon_private.can_view_profile_field(p.id, pp.last_seen_visibility) then pp.last_seen_at else null end,
      neon_private.can_view_profile_field(p.id, pp.last_seen_visibility)
    from public.profiles p
    left join public.profile_private pp on pp.user_id = p.id
    where p.id <> v_uid
      and lower(p.neon_id) like replace(v_prefix, '_', E'\\_') || '%' escape E'\\'
    order by p.neon_id
    limit 30;
end;
$function$;
revoke all on function public.neon_search_profiles(text) from public, anon;
grant execute on function public.neon_search_profiles(text) to authenticated;

drop function if exists public.neon_find_by_phone(text);
create function public.neon_find_by_phone(p_phone text)
returns table (
  id uuid, display_name text, neon_id text, avatar_url text,
  last_seen_at timestamptz, can_view_presence boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_phone !~ '^[+][1-9][0-9]{7,14} then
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
    select p.id, p.display_name, p.neon_id,
      case when neon_private.can_view_profile_field(p.id, pp.avatar_visibility) then p.avatar_url else null end,
      case when neon_private.can_view_profile_field(p.id, pp.last_seen_visibility) then pp.last_seen_at else null end,
      neon_private.can_view_profile_field(p.id, pp.last_seen_visibility)
    from public.phone_directory d
    join public.profiles p on p.id = d.user_id
    left join public.profile_private pp on pp.user_id = p.id
    where d.phone_e164 = p_phone and d.discoverable = true and d.user_id <> v_uid
    limit 1;
end;
$function$;
revoke all on function public.neon_find_by_phone(text) from public, anon;
grant execute on function public.neon_find_by_phone(text) to authenticated;

notify pgrst, 'reload schema';
commit;
 then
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
    select p.id, p.display_name, p.neon_id,
      case when neon_private.can_view_profile_field(p.id, pp.avatar_visibility) then p.avatar_url else null end,
      case when neon_private.can_view_profile_field(p.id, pp.last_seen_visibility) then pp.last_seen_at else null end,
      neon_private.can_view_profile_field(p.id, pp.last_seen_visibility)
    from public.phone_directory d
    join public.profiles p on p.id = d.user_id
    left join public.profile_private pp on pp.user_id = p.id
    where d.phone_e164 = p_phone and d.discoverable = true and d.user_id <> v_uid
    limit 1;
end;
$function$;
revoke all on function public.neon_find_by_phone(text) from public, anon;
grant execute on function public.neon_find_by_phone(text) to authenticated;

notify pgrst, 'reload schema';
commit;
