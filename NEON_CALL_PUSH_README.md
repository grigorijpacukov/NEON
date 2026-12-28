# NEON incoming-call push

This change adds push notifications for incoming WebRTC offers while the recipient's browser is closed.

## Deploy sequence

1. Deploy the updated Edge Function sources in:
   - `supabase/functions/push-dispatch/index.ts`
   - `supabase/functions/push-dispatch-android/index.ts`
2. Apply `supabase/NEON_CALL_PUSH_V1.sql` to the existing Supabase project.
3. Confirm the recipient has enabled Web Push (or Android FCM) on that device.
4. Test with two accounts and two physical devices. Tap the incoming-call notification to open NEON; the app then retrieves a recent unanswered offer and displays its incoming-call screen.

The service worker cannot accept a WebRTC call or keep media alive in the background. The notification is an alert and launch path only. The recipient must open NEON and tap Accept. Browser/OS notification delivery and background launch behavior remain platform-dependent.

No new secrets or paid services are introduced. Existing VAPID, FCM and webhook-secret configuration is reused.
