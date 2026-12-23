-- Restore last-seen display through the privacy-filtered profile RPC.
-- The timestamp is returned only for profiles the caller is already allowed to see.
begin;

drop function if exists public.neon_get_public_profiles(uuid[]);

create function public.neon_get_public_profiles(p_user_ids uuid[])
returns table (
  id uuid,
  display_name text,
  neon_id text,
  avatar_url text,
  last_seen_at timestamptz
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
    select p.id, p.display_name, p.neon_id, p.avatar_url, pp.last_seen_at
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
          select 1
          from public.chat_group_members mine
          join public.chat_group_members theirs on theirs.group_id = mine.group_id
          where mine.user_id = v_uid and theirs.user_id = p.id
        )
      );
end;
$function$;

revoke all on function public.neon_get_public_profiles(uuid[]) from public, anon;
grant execute on function public.neon_get_public_profiles(uuid[]) to authenticated;

notify pgrst, 'reload schema';
commit;
