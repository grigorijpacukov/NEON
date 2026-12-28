-- NEON CALL PUSH v1
-- Additive triggers: existing message push triggers remain unchanged.
-- The existing SECURITY DEFINER dispatch functions read the webhook secret from Vault
-- and call the already-configured Web Push / FCM Edge Functions.
drop trigger if exists neon_push_on_call_offer on public.call_signals;
create trigger neon_push_on_call_offer
after insert on public.call_signals
for each row
when (new.event_type = 'offer')
execute function public.neon_dispatch_message_push();

drop trigger if exists neon_push_on_call_offer_android on public.call_signals;
create trigger neon_push_on_call_offer_android
after insert on public.call_signals
for each row
when (new.event_type = 'offer')
execute function public.neon_dispatch_android_message_push();
