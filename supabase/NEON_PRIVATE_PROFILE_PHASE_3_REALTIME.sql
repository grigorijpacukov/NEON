-- NEON privacy rollout, phase 3: authorize private per-user Presence and typing channels.
-- Apply BEFORE deploying the matching app.js, so its first private-channel joins are authorized.
-- Then disable "Allow public access" in Supabase Dashboard > Realtime > Settings.
-- This migration does not touch production until explicitly applied.
-- Project: jqxaqqikervjyvizfnmn
-- RLS is already enabled and managed by Supabase on realtime.messages.
-- Do not ALTER the realtime table; Supabase now permits policy changes only.

begin;

drop policy if exists "NEON connected users can receive private presence and typing" on realtime.messages;
create policy "NEON connected users can receive private presence and typing"
  on realtime.messages
  for select
  to authenticated
  using (
    extension in ('presence', 'broadcast')
    and (
      case
        when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then split_part((select realtime.topic()), ':', 2)::uuid
        else null
      end = (select auth.uid())
      or exists (
        select 1
        from public.contacts c
        where c.user_id = (select auth.uid())
          and c.contact_id = case
            when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then split_part((select realtime.topic()), ':', 2)::uuid
            else null
          end
      )
      or exists (
        select 1
        from public.messages m
        where (
          m.sender_id = (select auth.uid())
          and m.recipient_id = case
            when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then split_part((select realtime.topic()), ':', 2)::uuid
            else null
          end
        )
        or (
          m.recipient_id = (select auth.uid())
          and m.sender_id = case
            when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            then split_part((select realtime.topic()), ':', 2)::uuid
            else null
          end
        )
      )
    )
  );

drop policy if exists "NEON users can publish own presence and connected typing" on realtime.messages;
create policy "NEON users can publish own presence and connected typing"
  on realtime.messages
  for insert
  to authenticated
  with check (
    (
      extension = 'presence'
      and case
        when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then split_part((select realtime.topic()), ':', 2)::uuid
        else null
      end = (select auth.uid())
    )
    or (
      extension = 'broadcast'
      and case
        when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        then split_part((select realtime.topic()), ':', 2)::uuid
        else null
      end <> (select auth.uid())
      and (
        exists (
          select 1
          from public.contacts c
          where c.user_id = (select auth.uid())
            and c.contact_id = case
              when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part((select realtime.topic()), ':', 2)::uuid
              else null
            end
        )
        or exists (
          select 1
          from public.messages m
          where (
            m.sender_id = (select auth.uid())
            and m.recipient_id = case
              when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part((select realtime.topic()), ':', 2)::uuid
              else null
            end
          )
          or (
            m.recipient_id = (select auth.uid())
            and m.sender_id = case
              when (select realtime.topic()) ~* '^neon-user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then split_part((select realtime.topic()), ':', 2)::uuid
              else null
            end
          )
        )
      )
    )
  );

commit;
