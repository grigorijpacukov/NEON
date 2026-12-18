-- NEON v7: secure WebRTC call signaling
create table if not exists public.call_signals (id uuid primary key default gen_random_uuid(), caller_id uuid not null references auth.users(id) on delete cascade, callee_id uuid not null references auth.users(id) on delete cascade, sender_id uuid not null references auth.users(id) on delete cascade, event_type text not null check (event_type in ('offer','answer','ice','reject','hangup','busy')), payload jsonb not null default '{}'::jsonb, created_at timestamptz not null default now(), constraint call_signals_distinct_users check (caller_id <> callee_id));
create index if not exists call_signals_pair_created_idx on public.call_signals (caller_id,callee_id,created_at desc);
alter table public.call_signals enable row level security;
grant select,insert on public.call_signals to authenticated;
drop policy if exists "NEON call signals participants read" on public.call_signals;
create policy "NEON call signals participants read" on public.call_signals for select to authenticated using ((select auth.uid())=caller_id or (select auth.uid())=callee_id);
drop policy if exists "NEON call signals sender insert" on public.call_signals;
create policy "NEON call signals sender insert" on public.call_signals for insert to authenticated with check ((select auth.uid())=sender_id and ((select auth.uid())=caller_id or (select auth.uid())=callee_id));
alter publication supabase_realtime add table public.call_signals;
