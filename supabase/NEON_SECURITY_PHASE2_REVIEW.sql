-- NEON security review: group-message write scope and RPC search_path hardening.
-- REVIEW ONLY: this file is intentionally NOT applied to Supabase production.
-- Test on a separate Supabase project before applying to any live environment.

begin;

-- A live catalog check confirmed authenticated currently has table-level UPDATE
-- on chat_group_messages. The existing RLS check fixes sender_id but does not
-- constrain group_id, so a sender could move their message into another group.
-- Remove broad column mutation and retain only message-body editing.
revoke update on table public.chat_group_messages from public, anon, authenticated;
revoke update (id, group_id, sender_id, body, created_at)
  on table public.chat_group_messages
  from public, anon, authenticated;
grant update (body) on table public.chat_group_messages to authenticated;

-- Require current group membership for edits and deletes as well as authorship.
drop policy if exists "Authors edit group messages" on public.chat_group_messages;
create policy "Authors edit group messages"
on public.chat_group_messages
for update
to authenticated
using (
  sender_id = (select auth.uid())
  and exists (
    select 1
    from public.chat_group_members m
    where m.group_id = chat_group_messages.group_id
      and m.user_id = (select auth.uid())
  )
)
with check (
  sender_id = (select auth.uid())
  and exists (
    select 1
    from public.chat_group_members m
    where m.group_id = chat_group_messages.group_id
      and m.user_id = (select auth.uid())
  )
);

drop policy if exists "Authors delete group messages" on public.chat_group_messages;
create policy "Authors delete group messages"
on public.chat_group_messages
for delete
to authenticated
using (
  sender_id = (select auth.uid())
  and exists (
    select 1
    from public.chat_group_members m
    where m.group_id = chat_group_messages.group_id
      and m.user_id = (select auth.uid())
  )
);

-- Remove mutable search_path from phone RPCs. Fully qualify auth.uid() and
-- table references so these SECURITY DEFINER functions remain deterministic.
create or replace function public.neon_set_phone(
  p_phone text,
  p_discoverable boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_phone is null or btrim(p_phone) = '' then
    delete from public.phone_directory where user_id = v_uid;
    return;
  end if;

  if p_phone !~ '^[+][1-9][0-9]{7,14}$' then
    raise exception 'Use international format, e.g. +79991234567';
  end if;

  insert into public.phone_directory(user_id, phone_e164, discoverable, updated_at)
  values (v_uid, p_phone, coalesce(p_discoverable, true), now())
  on conflict (user_id) do update
    set phone_e164 = excluded.phone_e164,
        discoverable = excluded.discoverable,
        updated_at = now();
end;
$function$;

alter function public.neon_get_my_phone() set search_path = '';

commit;

-- Separate product/security decision required:
-- neon_set_phone currently accepts any syntactically valid phone number without
-- proving ownership. Do not treat phone-directory entries as verified identity
-- until the app has a verified-phone/OTP flow or the function checks a verified
-- Supabase Auth phone claim.
