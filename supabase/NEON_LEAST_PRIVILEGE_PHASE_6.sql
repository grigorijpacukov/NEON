-- NEON least-privilege cleanup: disable obsolete call signaling and remove unused table privileges.
-- Apply only after the no-calls frontend is deployed and legacy clients have refreshed.
-- call_signals is currently empty and the frontend no longer references it.
-- This migration does not drop the table or alter production until explicitly applied.

begin;

-- Calls were removed from the application. Revoke both table-level AND column-level
-- grants because REVOKE ALL ON TABLE alone does not remove column grants.
revoke all privileges on table public.call_signals from anon, authenticated;
revoke all privileges (id, caller_id, callee_id, sender_id, event_type, payload, created_at)
  on table public.call_signals from anon, authenticated;

-- These roles need row-level CRUD only. They do not need to create triggers,
-- define foreign keys, or truncate application tables.
revoke truncate, trigger
  on table public.profiles, public.messages, public.contacts
  from anon, authenticated;

-- REFERENCES can also be granted at column level; revoke it explicitly for every column.
revoke references (id, display_name, neon_id, created_at, avatar_url, status_text, last_seen_at)
  on table public.profiles from anon, authenticated;
revoke references (id, sender_id, recipient_id, body, created_at, message_type, file_path, file_name, file_mime, file_size)
  on table public.messages from anon, authenticated;
revoke references (user_id, contact_id, created_at)
  on table public.contacts from anon, authenticated;

commit;
