-- NEON least-privilege cleanup: disable obsolete call signaling and remove unused table privileges.
-- Apply only after the no-calls frontend is deployed and legacy clients have refreshed.
-- call_signals is currently empty and the frontend no longer references it.
-- This migration does not drop the table or alter production until explicitly applied.

begin;

-- Calls were removed from the application. Prevent old clients/API roles from using the legacy table.
revoke all privileges on table public.call_signals from anon, authenticated;

-- These roles need row-level CRUD only. They do not need to create triggers,
-- define foreign keys, or truncate application tables.
revoke truncate, references, trigger
  on table public.profiles, public.messages, public.contacts
  from anon, authenticated;

commit;
