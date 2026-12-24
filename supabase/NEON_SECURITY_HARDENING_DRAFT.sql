-- NEON security hardening draft. Review and test on a non-production project first.
-- This file does not run automatically and must not be applied to production as-is.

-- These tables are internal implementation details. SECURITY DEFINER RPCs and
-- service-role Edge Functions are the only intended access paths.
revoke all on table public.phone_search_limits from anon, authenticated, public;
revoke all on table public.push_devices from anon, authenticated, public;
grant all on table public.push_devices to service_role;

-- Internal rate-limit table is not a client API.
revoke all on table neon_private.profile_search_rate_limits from anon, authenticated, public;
revoke all on schema neon_private from anon, authenticated, public;
-- Authenticated users need schema USAGE only for the private helper invoked by
-- the messages RLS policy; neon_private is not exposed through the Data API.
grant usage on schema neon_private to authenticated;

-- These two RPCs only read/write the caller's own phone-directory row.
-- Their existing table RLS policies already enforce user_id = auth.uid(),
-- so SECURITY INVOKER is sufficient and avoids unnecessary privilege elevation.
create or replace function public.neon_get_my_phone()
returns table(phone_e164 text, discoverable boolean)
language sql
security invoker
set search_path = ''
as $function$
  select d.phone_e164, d.discoverable
  from public.phone_directory d
  where d.user_id = (select auth.uid())
  limit 1
$function$;

create or replace function public.neon_set_phone(p_phone text, p_discoverable boolean)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_phone is null or btrim(p_phone) = '' then
    delete from public.phone_directory where user_id = v_uid;
    return;
  end if;

  if p_phone !~ '^\+[1-9][0-9]{7,14}$' then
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

revoke all on function public.neon_get_my_phone() from public, anon;
revoke all on function public.neon_set_phone(text, boolean) from public, anon;
grant execute on function public.neon_get_my_phone() to authenticated;
grant execute on function public.neon_set_phone(text, boolean) to authenticated;

-- Keep the remaining SECURITY DEFINER search RPCs only after code review:
-- neon_find_by_phone, neon_get_public_profiles, neon_search_profiles.
-- They validate auth.uid(), enforce result limits and apply privacy checks.
-- Do not revoke authenticated EXECUTE until the client search flows are replaced.
-- Do not move pg_net until the trigger function schema references are updated
-- and extension dependencies are verified.
