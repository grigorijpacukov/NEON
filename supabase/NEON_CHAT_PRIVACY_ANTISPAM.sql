-- NEON chat privacy and anti-abuse controls
create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_no_self check (blocker_id <> blocked_id)
);
alter table public.user_blocks enable row level security;
drop policy if exists "Users read own blocks" on public.user_blocks;
create policy "Users read own blocks" on public.user_blocks for select to authenticated
using ((select auth.uid()) = blocker_id);
drop policy if exists "Users create own blocks" on public.user_blocks;
create policy "Users create own blocks" on public.user_blocks for insert to authenticated
with check ((select auth.uid()) = blocker_id and blocker_id <> blocked_id);
drop policy if exists "Users remove own blocks" on public.user_blocks;
create policy "Users remove own blocks" on public.user_blocks for delete to authenticated
using ((select auth.uid()) = blocker_id);
grant select, insert, delete on public.user_blocks to authenticated;
grant all on public.user_blocks to service_role;
create index if not exists user_blocks_blocked_id_idx on public.user_blocks(blocked_id);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  reason text not null check (reason in ('spam','scam','harassment','inappropriate','other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'open' check (status in ('open','reviewed','actioned','dismissed')),
  created_at timestamptz not null default now(),
  constraint user_reports_no_self check (reporter_id <> reported_user_id)
);
alter table public.user_reports enable row level security;
drop policy if exists "Users submit own reports" on public.user_reports;
create policy "Users submit own reports" on public.user_reports for insert to authenticated
with check (
  reporter_id = (select auth.uid())
  and reported_user_id <> (select auth.uid())
  and (message_id is null or exists (
    select 1 from public.messages m
    where m.id = message_id
      and ((m.sender_id = (select auth.uid()) and m.recipient_id = reported_user_id)
        or (m.recipient_id = (select auth.uid()) and m.sender_id = reported_user_id))
  ))
);
drop policy if exists "NEON admin reads reports" on public.user_reports;
create policy "NEON admin reads reports" on public.user_reports for select to authenticated
using ((select auth.uid()) = '02d25657-e83a-4064-8a08-a11bc214f732'::uuid);
drop policy if exists "NEON admin updates reports" on public.user_reports;
create policy "NEON admin updates reports" on public.user_reports for update to authenticated
using ((select auth.uid()) = '02d25657-e83a-4064-8a08-a11bc214f732'::uuid)
with check ((select auth.uid()) = '02d25657-e83a-4064-8a08-a11bc214f732'::uuid);
grant insert on public.user_reports to authenticated;
grant select, update on public.user_reports to authenticated;
grant all on public.user_reports to service_role;
create index if not exists user_reports_status_created_idx on public.user_reports(status, created_at desc);

-- Replace the permissive message insert policy with one that also enforces blocks.
drop policy if exists "Users send valid messages as themselves" on public.messages;
create policy "Users send valid messages as themselves" on public.messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and sender_id <> recipient_id
  and not exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = recipient_id)
       or (b.blocker_id = recipient_id and b.blocked_id = (select auth.uid()))
  )
  and (
    (message_type = 'text' and file_path is null)
    or (message_type = any(array['image','file','audio']) and file_path is not null and split_part(file_path,'/',1) = (select auth.uid())::text)
    or (message_type = 'sticker' and file_path is null and body = any(array['❤️','😂','🔥','👍','😍','🎉','😎','🤝','💯','🥳']))
    or (message_type = 'poll' and file_path is null and body = 'Опрос')
  )
);

-- Private per-account send counters. No client can read or alter this table.
create schema if not exists neon_private;
revoke all on schema neon_private from public, anon, authenticated;
create table if not exists neon_private.message_send_rate_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  minute_bucket timestamptz not null,
  minute_count integer not null default 0,
  hour_bucket timestamptz not null,
  hour_count integer not null default 0
);
alter table neon_private.message_send_rate_limits enable row level security;
revoke all on neon_private.message_send_rate_limits from public, anon, authenticated;
grant all on neon_private.message_send_rate_limits to postgres, service_role;

create or replace function public.neon_guard_message_send()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := clock_timestamp();
  v_minute timestamptz;
  v_hour timestamptz;
  v_minute_count integer;
  v_hour_count integer;
begin
  if v_uid is null then
    return new;
  end if;
  if new.sender_id <> v_uid then
    raise exception using errcode = '42501', message = 'NEON_INVALID_SENDER';
  end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = v_uid and b.blocked_id = new.recipient_id)
       or (b.blocker_id = new.recipient_id and b.blocked_id = v_uid)
  ) then
    raise exception using errcode = '42501', message = 'NEON_USER_BLOCKED';
  end if;
  v_minute := date_trunc('minute', v_now);
  v_hour := date_trunc('hour', v_now);
  insert into neon_private.message_send_rate_limits(user_id, minute_bucket, minute_count, hour_bucket, hour_count)
  values (v_uid, v_minute, 1, v_hour, 1)
  on conflict (user_id) do update set
    minute_count = case when neon_private.message_send_rate_limits.minute_bucket = excluded.minute_bucket
      then neon_private.message_send_rate_limits.minute_count + 1 else 1 end,
    minute_bucket = excluded.minute_bucket,
    hour_count = case when neon_private.message_send_rate_limits.hour_bucket = excluded.hour_bucket
      then neon_private.message_send_rate_limits.hour_count + 1 else 1 end,
    hour_bucket = excluded.hour_bucket
  returning minute_count, hour_count into v_minute_count, v_hour_count;
  if v_minute_count > 30 then
    raise exception using errcode = 'P0001', message = 'NEON_RATE_LIMIT_MINUTE';
  end if;
  if v_hour_count > 300 then
    raise exception using errcode = 'P0001', message = 'NEON_RATE_LIMIT_HOUR';
  end if;
  return new;
end;
$function$;
revoke all on function public.neon_guard_message_send() from public, anon, authenticated;
drop trigger if exists neon_guard_message_send on public.messages;
create trigger neon_guard_message_send
before insert on public.messages
for each row execute function public.neon_guard_message_send();

create index if not exists messages_sender_created_idx on public.messages(sender_id, created_at desc);
create index if not exists messages_recipient_created_idx on public.messages(recipient_id, created_at desc);
