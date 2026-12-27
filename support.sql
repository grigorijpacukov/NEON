-- NEON Support tickets. Run once in Supabase SQL Editor.
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('problem','account','security','idea','other')),
  subject text not null check (char_length(subject) between 1 and 100),
  message text not null check (char_length(message) between 1 and 4000),
  status text not null default 'open' check (status in ('open','in_progress','answered','closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
drop policy if exists "Users create own support tickets" on public.support_tickets;
create policy "Users create own support tickets" on public.support_tickets for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users read own support tickets" on public.support_tickets;
create policy "Users read own support tickets" on public.support_tickets for select to authenticated using (auth.uid() = user_id or auth.uid() = '02d25657-e83a-4064-8a08-a11bc214f732'::uuid);
drop policy if exists "Admin updates support tickets" on public.support_tickets;
create policy "Admin updates support tickets" on public.support_tickets for update to authenticated using (auth.uid() = '02d25657-e83a-4064-8a08-a11bc214f732'::uuid) with check (auth.uid() = '02d25657-e83a-4064-8a08-a11bc214f732'::uuid);
-- Start from an explicit least-privilege grant set, including PUBLIC inheritance.
revoke all on public.support_tickets from public, anon, authenticated;
grant select, update on public.support_tickets to authenticated;
-- Prevent users from setting admin-controlled fields during ticket creation.
revoke insert on public.support_tickets from public, anon, authenticated;
grant insert (user_id, category, subject, message) on public.support_tickets to authenticated;
