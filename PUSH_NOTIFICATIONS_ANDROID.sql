-- NEON Android FCM dispatch trigger.
-- Applied to Supabase project jqxaqqikervjyvizfnmn.
-- Uses the existing webhook secret in Supabase Vault; never place it in client code.

create or replace function public.neon_dispatch_android_message_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  hook_secret text;
begin
  select decrypted_secret into hook_secret
  from vault.decrypted_secrets
  where name = 'neon_push_webhook_secret'
  limit 1;

  if hook_secret is null then
    raise warning 'NEON push webhook secret is missing; Android notification skipped';
    return new;
  end if;

  perform net.http_post(
    url := 'https://jqxaqqikervjyvizfnmn.supabase.co/functions/v1/push-dispatch-android',
    body := jsonb_build_object(
      'type', 'INSERT',
      'schema', 'public',
      'table', tg_table_name,
      'record', to_jsonb(new),
      'old_record', null
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-neon-hook-secret', hook_secret
    ),
    timeout_milliseconds := 5000
  );

  return new;
end;
$;

-- Trigger functions are not callable through the public Data API.
revoke execute on function public.neon_dispatch_android_message_push() from public, anon, authenticated;

drop trigger if exists neon_push_on_direct_message_android on public.messages;
create trigger neon_push_on_direct_message_android
after insert on public.messages
for each row execute function public.neon_dispatch_android_message_push();

-- Also notify Android group members, excluding the sender.
drop trigger if exists neon_push_on_group_message_android on public.chat_group_messages;
create trigger neon_push_on_group_message_android
after insert on public.chat_group_messages
for each row execute function public.neon_dispatch_android_message_push();
