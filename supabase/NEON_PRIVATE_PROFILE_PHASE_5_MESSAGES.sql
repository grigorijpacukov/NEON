-- NEON message integrity hardening
-- Review and apply only after deploying the compatible frontend.
-- This script is intentionally staged; it has NOT been applied to production.

begin;

-- The production table already has NOT NULL body/message_type plus
-- messages_body_check (1..5000 chars) and messages_message_type_check.
-- Add only the new cross-field constraints here to avoid duplicate checks.
alter table public.messages
  add constraint messages_not_self
    check (sender_id <> recipient_id),
  add constraint messages_payload_shape
    check (
      (message_type = 'text'
        and char_length(body) between 1 and 5000
        and file_path is null
        and file_name is null
        and file_mime is null
        and file_size is null)
      or
      (message_type in ('image', 'file')
        and char_length(body) between 1 and 5000
        and file_path is not null
        and file_mime is not null
        and file_size is not null
        and file_path like sender_id::text || '/%'
        and file_name is not null
        and char_length(file_name) between 1 and 255
        and file_mime in (
          'image/jpeg', 'image/png', 'image/webp',
          'application/pdf', 'text/plain', 'application/zip',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        and file_size between 1 and 15728640
        and ((message_type = 'image' and file_mime in ('image/jpeg','image/png','image/webp'))
          or (message_type = 'file' and file_mime not in ('image/jpeg','image/png','image/webp'))))
    );

drop policy if exists "Users send as themselves" on public.messages;
create policy "Users send valid messages as themselves"
on public.messages
for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and recipient_id <> (select auth.uid())
  and message_type in ('text', 'image', 'file')
  and char_length(body) <= 5000
  and (
    (message_type = 'text'
      and char_length(body) between 1 and 5000
      and file_path is null
      and file_name is null
      and file_mime is null
      and file_size is null)
    or
    (message_type in ('image', 'file')
      and char_length(body) between 1 and 5000
      and file_path is not null
      and file_path like (select auth.uid())::text || '/%'
      and file_name is not null
      and file_mime is not null
      and file_size is not null
      and char_length(file_name) between 1 and 255
      and file_mime in (
        'image/jpeg', 'image/png', 'image/webp',
        'application/pdf', 'text/plain', 'application/zip',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
      and file_size between 1 and 15728640
      and ((message_type = 'image' and file_mime in ('image/jpeg','image/png','image/webp'))
        or (message_type = 'file' and file_mime not in ('image/jpeg','image/png','image/webp'))))
  )
);


-- Server-side per-account message rate limit: 20 messages per 60-second window.
create schema if not exists neon_private;
revoke all on schema neon_private from public, anon, authenticated;

create table if not exists neon_private.message_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null,
  message_count integer not null check (message_count between 1 and 21)
);
-- Defense in depth: no client policies exist; only the privileged trigger function accesses this table.
alter table neon_private.message_rate_limits enable row level security;
revoke all on table neon_private.message_rate_limits from public, anon, authenticated;

create or replace function neon_private.enforce_message_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_now timestamptz := clock_timestamp();
  v_count integer;
begin
  if v_user_id is null or new.sender_id <> v_user_id then
    raise insufficient_privilege using message = 'Invalid message sender';
  end if;

  insert into neon_private.message_rate_limits(user_id, window_started_at, message_count)
  values (v_user_id, v_now, 1)
  on conflict (user_id) do update
    set window_started_at = case
          when neon_private.message_rate_limits.window_started_at <= v_now - interval '1 minute' then v_now
          else neon_private.message_rate_limits.window_started_at end,
        message_count = case
          when neon_private.message_rate_limits.window_started_at <= v_now - interval '1 minute' then 1
          else neon_private.message_rate_limits.message_count + 1 end
  returning message_count into v_count;

  if v_count > 20 then
    raise exception 'Message rate limit exceeded. Try again shortly.' using errcode = 'P0001';
  end if;
  return new;
end;
$function$;
revoke all on function neon_private.enforce_message_rate_limit() from public, anon, authenticated;
drop trigger if exists enforce_message_rate_limit on public.messages;
create trigger enforce_message_rate_limit
before insert on public.messages
for each row execute function neon_private.enforce_message_rate_limit();

commit;
