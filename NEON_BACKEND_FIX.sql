-- Applied to Supabase project NEON (jqxaqqikervjyvizfnmn)
-- Date: 2026-12-18

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS "Senders delete own messages" ON public.messages;
CREATE POLICY "Senders delete own messages" ON public.messages
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS "Users read own conversations" ON public.messages;
CREATE POLICY "Users read own conversations" ON public.messages
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = sender_id OR (select auth.uid()) = recipient_id);

DROP POLICY IF EXISTS "Users send as themselves" ON public.messages;
CREATE POLICY "Users send as themselves" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS "Users create own profile" ON public.profiles;
CREATE POLICY "Users create own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

CREATE INDEX IF NOT EXISTS messages_recipient_chat_idx
  ON public.messages (recipient_id, sender_id, created_at);

-- Realtime: applied to Supabase project NEON (jqxaqqikervjyvizfnmn)
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- Contacts table (applied to Supabase project NEON)
CREATE TABLE IF NOT EXISTS public.contacts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contacts_pkey PRIMARY KEY (user_id, contact_id),
  CONSTRAINT contacts_no_self CHECK (user_id <> contact_id)
);
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users read own contacts" ON public.contacts;
CREATE POLICY "Users read own contacts" ON public.contacts
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS "Users add own contacts" ON public.contacts;
CREATE POLICY "Users add own contacts" ON public.contacts
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND user_id <> contact_id);
DROP POLICY IF EXISTS "Users delete own contacts" ON public.contacts;
CREATE POLICY "Users delete own contacts" ON public.contacts
  FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);
CREATE INDEX IF NOT EXISTS contacts_contact_id_idx ON public.contacts(contact_id);


-- Profile editing and avatar storage (applied to Supabase project NEON)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS status_text text NOT NULL DEFAULT '';
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('neon-avatars', 'neon-avatars', true, 3145728, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public=true, file_size_limit=3145728, allowed_mime_types=ARRAY['image/jpeg','image/png','image/webp'];
DROP POLICY IF EXISTS "NEON avatars public read" ON storage.objects;
CREATE POLICY "NEON avatars public read" ON storage.objects FOR SELECT USING (bucket_id='neon-avatars');
DROP POLICY IF EXISTS "NEON users upload own avatar" ON storage.objects;
CREATE POLICY "NEON users upload own avatar" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='neon-avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text);
DROP POLICY IF EXISTS "NEON users update own avatar" ON storage.objects;
CREATE POLICY "NEON users update own avatar" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='neon-avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text) WITH CHECK (bucket_id='neon-avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text);
DROP POLICY IF EXISTS "NEON users delete own avatar" ON storage.objects;
CREATE POLICY "NEON users delete own avatar" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='neon-avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text);

-- NEON v6: attachments and presence metadata
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'text';
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS file_path text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS file_name text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS file_mime text;
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS file_size bigint;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.messages'::regclass AND conname='messages_message_type_check') THEN ALTER TABLE public.messages ADD CONSTRAINT messages_message_type_check CHECK (message_type IN ('text','image','file')) NOT VALID; END IF; END $$;
ALTER TABLE public.messages VALIDATE CONSTRAINT messages_message_type_check;
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types) VALUES ('neon-chat-files','neon-chat-files',false,15728640,ARRAY['image/jpeg','image/png','image/webp','application/pdf','text/plain','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']) ON CONFLICT (id) DO UPDATE SET public=false,file_size_limit=15728640,allowed_mime_types=EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS "NEON chat files upload own" ON storage.objects;
CREATE POLICY "NEON chat files upload own" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='neon-chat-files' AND (storage.foldername(name))[1]=(select auth.uid())::text);
DROP POLICY IF EXISTS "NEON chat files read participants" ON storage.objects;
CREATE POLICY "NEON chat files read participants" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='neon-chat-files' AND ((storage.foldername(name))[1]=(select auth.uid())::text OR EXISTS (SELECT 1 FROM public.messages m WHERE m.file_path=name AND ((select auth.uid())=m.sender_id OR (select auth.uid())=m.recipient_id))));
DROP POLICY IF EXISTS "NEON chat files delete own" ON storage.objects;
CREATE POLICY "NEON chat files delete own" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='neon-chat-files' AND (storage.foldername(name))[1]=(select auth.uid())::text);


-- NEON v7: call signaling table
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
