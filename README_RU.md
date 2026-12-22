# NEON — актуальная документация

NEON — веб-мессенджер на HTML/CSS/JavaScript с Supabase и установкой на устройство как PWA. Android-версия использует нативную WebView-оболочку.

## Функции
- Регистрация и вход по электронной почте и паролю через Supabase Auth.
- Поиск пользователей по NEON ID, контакты и личные переписки.
- Доставка сообщений через Supabase Realtime с резервным опросом.
- Профиль, аватары, вложения, русский и английский интерфейсы.
- Service Worker и PWA-манифест.
- Push-архитектура для iPhone PWA (Web Push/VAPID) и Android APK (Firebase Cloud Messaging).

## Push-уведомления
- Web Push: Edge Functions регистрации/отправки и триггер личных сообщений активны; VAPID-ключи хранятся в Supabase Vault.
- Android: FCM-клиент, регистрация токена, серверная функция отправки и триггер личных сообщений подготовлены.
- Для включения Android-отправки добавь `FCM_SERVICE_ACCOUNT_JSON` в Supabase Edge Function Secrets и `GOOGLE_SERVICES_JSON_BASE64` в GitHub Actions Secrets, затем собери APK.
- Реальную доставку на физических iPhone и Android необходимо подтвердить тестами из `PUSH_NOTIFICATIONS_SETUP_RU.md`.
- Push содержит только нейтральный текст уведомления, а не содержимое переписки.

## Ограничения
- Аудио- и видеозвонки удалены из интерфейса и клиентского кода.
- **Сквозного шифрования (E2EE) нет.** RLS не заменяет E2EE.
- Политика SELECT для `profiles` требует отдельного аудита приватности.
- Перед публичным запуском нужны тесты двух независимых аккаунтов и устройств, аудит RLS/Storage и проверка защиты от злоупотреблений.

## Безопасность
- В клиентском коде используется только Supabase publishable key. Секретный/service-role ключ нельзя помещать во frontend.
- Проверку скомпрометированных паролей в Supabase Auth нужно включить в настройках проекта.

## Разработка
- `index.html`, `style.css`, `app.js` — веб-клиент.
- `sw.js`, `manifest.json` — PWA.
- `android-app/` — Android WebView-клиент с FCM.
- Инструкции: `ANDROID_BUILD_RU.md`, `PUSH_NOTIFICATIONS_SETUP_RU.md`.
