# NEON Push Notifications

This branch adds native Android FCM plumbing and documents iPhone Web Push setup.

## iPhone web app

The existing Supabase Edge Functions `push-register` and `push-dispatch` provide Web Push registration and delivery. VAPID keys are generated and stored in Supabase Vault on first authenticated config request. On iPhone, install the site from Safari using Share → Add to Home Screen, launch the installed web app, sign in, and enable notifications.

## Android APK

The Android WebView shell now points to the production NEON site and exposes `NeonAndroid.requestPushPermission()`. Firebase Messaging retrieves an FCM registration token and passes it to the existing `push-register-android` Edge Function. `NeonFirebaseMessagingService` handles foreground notifications; FCM handles notification payloads in the background.

Firebase app package name: `app.neon.messenger`.

Required configuration:
- GitHub Actions secret `GOOGLE_SERVICES_JSON_BASE64`: base64-encoded Firebase `google-services.json` for package `app.neon.messenger`.
- Supabase Edge Function secret `FCM_SERVICE_ACCOUNT_JSON`: JSON service-account key with Firebase Cloud Messaging send permission.

Never commit either credential. See `ANDROID_BUILD_RU.md` and `PUSH_NOTIFICATIONS_SETUP_RU.md`.

## Server delivery

The Supabase project has:
- `push-register-android` for authenticated token registration.
- `push-dispatch-android` for FCM HTTP v1 delivery.
- A database trigger on `public.messages` calling the Android dispatch function with the existing Vault webhook secret.

The Android sender returns HTTP 503 until `FCM_SERVICE_ACCOUNT_JSON` is configured. Real-device delivery tests are still required.
