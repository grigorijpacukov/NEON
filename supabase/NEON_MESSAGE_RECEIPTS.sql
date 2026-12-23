-- NEON message delivery and read receipts
create table if not exists public.message_receipts (
  message_id uuid not null references public.messages(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  delivered_at timestamptz not null default now(),
  read_at timestamptz,
  primary key (message_id, recipient_id),
  constraint message_receipts_read_after_delivery check (read_at is null or read_at >= delivered_at)
);
alter table public.message_receipts enable row level security;
drop policy if exists "Participants can read message receipts" on public.message_receipts;
create policy "Participants can read message receipts" on public.message_receipts
for select to authenticated using (
  recipient_id = (select auth.uid())
  or exists (select 1 from public.messages m where m.id = message_id and m.sender_id = (select auth.uid()))
);
drop policy if exists "Recipients can create own message receipts" on public.message_receipts;
create policy "Recipients can create own message receipts" on public.message_receipts
for insert to authenticated with check (
  recipient_id = (select auth.uid())
  and exists (select 1 from public.messages m where m.id = message_id and m.recipient_id = (select auth.uid()))
);
drop policy if exists "Recipients can update own message receipts" on public.message_receipts;
create policy "Recipients can update own message receipts" on public.message_receipts
for update to authenticated using (
  recipient_id = (select auth.uid())
  and exists (select 1 from public.messages m where m.id = message_id and m.recipient_id = (select auth.uid()))
) with check (
  recipient_id = (select auth.uid())
  and exists (select 1 from public.messages m where m.id = message_id and m.recipient_id = (select auth.uid()))
);
grant select, insert, update on public.message_receipts to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='message_receipts') then
    alter publication supabase_realtime add table public.message_receipts;
  end if;
end $$;
