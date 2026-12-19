-- NEON Storage hardening: recipients may read only files uploaded by the sender.
-- Apply after the existing Storage policies are present. This does not change bucket visibility.
begin;

drop policy if exists "NEON chat files read participants" on storage.objects;

create policy "NEON chat files read participants"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'neon-chat-files'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or exists (
        select 1
        from public.messages m
        where m.file_path = storage.objects.name
          and (storage.foldername(storage.objects.name))[1] = m.sender_id::text
          and (
            (select auth.uid()) = m.sender_id
            or (select auth.uid()) = m.recipient_id
          )
      )
    )
  );

commit;
