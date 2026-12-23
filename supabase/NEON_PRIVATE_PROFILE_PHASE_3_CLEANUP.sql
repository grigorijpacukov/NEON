-- Phase 3: run only after successful two-account testing of the deployed client.
-- Phase 1 copied the private values to profile_private; Phase 2 restricted direct profile reads.

begin;
alter table public.profiles drop column if exists status_text;
alter table public.profiles drop column if exists last_seen_at;
commit;
