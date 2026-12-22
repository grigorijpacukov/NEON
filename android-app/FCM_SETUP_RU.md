# NEON Android APK

This project builds the native Android shell for NEON Messenger.

## Firebase setup required before a working FCM build

1. In Firebase Console, create/select the project **NEON Messenger**.
2. Add an Android app with package ID **app.neon.messenger**.
3. Download `google-services.json` and place it at `android-app/app/google-services.json`.
4. In Firebase Project settings, enable Cloud Messaging. In Google Cloud for the same project, ensure the Firebase Cloud Messaging API is enabled.
5. Create a service account with permission to send Firebase Cloud Messaging messages. Store the complete service-account JSON in Supabase Edge Function secret `FCM_SERVICE_ACCOUNT_JSON`. Never commit this file or paste its private key into chat.
6. Set a long random value as Supabase Edge Function secret `NEON_WEBHOOK_SECRET`.
7. Configure a Supabase Database Webhook on INSERT to `public.messages`, calling:
   `https://jqxaqqikervjyvizfnmn.supabase.co/functions/v1/push-dispatch-android`
   Send JSON containing the inserted row as `record`, and add header `x-neon-hook-secret: <same NEON_WEBHOOK_SECRET>`.
8. Build the APK from this directory. The Google Services Gradle plugin requires the file from step 3.

The app requests Android 13+ notification permission through the native Android API. After the user signs into NEON and taps the notification control, the FCM token is registered using the authenticated Supabase session.

## Important

- Do not commit `google-services.json`, service-account JSON, private keys, or signing keys.
- FCM delivery requires Google Play Services on the Android device.
- The Android package ID is now `app.neon.messenger`. This is a new application ID compared with the old erroneous `app.ironplan.mobile` shell, so Android treats it as a separate app.
- A successful build alone does not prove delivery. Test with two NEON accounts, with the receiving app backgrounded and then fully closed.
