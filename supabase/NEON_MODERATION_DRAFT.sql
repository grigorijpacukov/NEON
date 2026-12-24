-- NEON moderation groundwork. DRAFT ONLY: review before applying to any database.
-- Creates only new tables. Does not alter or delete existing user data.

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_blocks_not_self check (blocker_id <> blocked_id),
  constraint user_blocks_pk primary key (blocker_id, blocked_id)
);

create index if not exists user_blocks_blocked_id_idx
  on public.user_blocks(blocked_id);

alter table public.user_blocks enable row level security;

drop policy if exists "Users read own blocks" on public.user_blocks;
create policy "Users read own blocks"
  on public.user_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

drop policy if exists "Users create own blocks" on public.user_blocks;
create policy "Users create own blocks"
  on public.user_blocks for insert to authenticated
  with check (
    blocker_id = (select auth.uid())
    and blocker_id <> blocked_id
  );

drop policy if exists "Users remove own blocks" on public.user_blocks;
create policy "Users remove own blocks"
  on public.user_blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

revoke all on public.user_blocks from anon, public;
grant select, insert, delete on public.user_blocks to authenticated;

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid references auth.users(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  category text not null check (
    category in ('spam', 'harassment', 'threats', 'illegal_content', 'impersonation', 'other')
  ),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'pending' check (
    status in ('pending', 'reviewing', 'resolved', 'rejected')
  ),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint user_reports_not_self check (
    reported_user_id is null or reporter_id <> reported_user_id
  )
);

create index if not exists user_reports_queue_idx
  on public.user_reports(status, created_at desc);

create index if not exists user_reports_reporter_idx
  on public.user_reports(reporter_id, created_at desc);

alter table public.user_reports enable row level security;

drop policy if exists "Users read own reports" on public.user_reports;
create policy "Users read own reports"
  on public.user_reports for select to authenticated
  using (reporter_id = (select auth.uid()));

drop policy if exists "Users submit own reports" on public.user_reports;
create policy "Users submit own reports"
  on public.user_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (reported_user_id is null or reported_user_id <> (select auth.uid()))
    and status = 'pending'
    and reviewed_at is null
  );

revoke all on public.user_reports from anon, public;
grant select, insert on public.user_reports to authenticated;

-- Deliberately no client UPDATE/DELETE policy for reports.
-- Moderation queue access must be implemented through a server-side admin
-- function with a server-controlled role, never user-editable metadata.
-- UI must enforce blocks in contact search, direct chats, groups and push delivery.


-- A private, non-PostgREST helper used by the direct-message INSERT policy.
create or replace function neon_private.neon_users_blocked(p_user_a uuid, p_user_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.user_blocks b
    where (b.blocker_id = p_user_a and b.blocked_id = p_user_b)
       or (b.blocker_id = p_user_b and b.blocked_id = p_user_a)
  );
$function$;

grant usage on schema neon_private to authenticated;
revoke all on function neon_private.neon_users_blocked(uuid, uuid) from public, anon;
grant execute on function neon_private.neon_users_blocked(uuid, uuid) to authenticated;

drop policy if exists "Users send valid messages as themselves" on public.messages;
create policy "Users send valid messages as themselves"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and sender_id <> recipient_id
    and not neon_private.neon_users_blocked(sender_id, recipient_id)
    and (
      (message_type = 'text' and file_path is null)
      or (
        message_type in ('image', 'file', 'audio')
        and file_path is not null
        and split_part(file_path, '/', 1) = (select auth.uid())::text
      )
      or (
        message_type = 'sticker' and file_path is null
        and body in ('❤️','😂','🔥','👍','😍','🎉','😎','🤝','💯','🥳')
      )
      or (message_type = 'poll' and file_path is null and body = 'Опрос')
    )
  );
