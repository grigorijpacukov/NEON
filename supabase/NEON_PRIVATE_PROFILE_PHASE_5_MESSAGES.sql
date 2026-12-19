-- NEON message integrity hardening
-- Review and apply only after deploying the compatible frontend.
-- This script is intentionally staged; it has NOT been applied to production.

begin;

alter table public.messages
  add constraint messages_body_max_5000
    check (char_length(body) <= 5000),
  add constraint messages_not_self
    check (sender_id <> recipient_id),
  add constraint messages_type_allowed
    check (message_type in ('text', 'image', 'file')),
  add constraint messages_payload_shape
    check (
      (message_type = 'text'
        and char_length(body) between 1 and 5000
        and file_path is null
        and file_name is null
        and file_mime is null
        and file_size is null)
      or
      (message_type in ('image', 'file')
        and char_length(body) <= 5000
        and file_path is not null
        and file_path like sender_id::text || '/%'
        and file_name is not null
        and char_length(file_name) between 1 and 255
        and file_mime in (
          'image/jpeg', 'image/png', 'image/webp',
          'application/pdf', 'text/plain', 'application/zip',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        )
        and file_size between 1 and 15728640)
    );

drop policy if exists "Users send as themselves" on public.messages;
create policy "Users send valid messages as themselves"
on public.messages
for insert
to authenticated
with check (
  sender_id = (select auth.uid())
  and recipient_id <> (select auth.uid())
  and message_type in ('text', 'image', 'file')
  and char_length(body) <= 5000
  and (
    (message_type = 'text'
      and char_length(body) between 1 and 5000
      and file_path is null
      and file_name is null
      and file_mime is null
      and file_size is null)
    or
    (message_type in ('image', 'file')
      and file_path like (select auth.uid())::text || '/%'
      and file_name is not null
      and char_length(file_name) between 1 and 255
      and file_mime in (
        'image/jpeg', 'image/png', 'image/webp',
        'application/pdf', 'text/plain', 'application/zip',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      )
      and file_size between 1 and 15728640)
  )
);

commit;
