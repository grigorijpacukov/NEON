# NEON Android — подключение Firebase Cloud Messaging

## Конфигурация приложения
- Android package/applicationId: `app.neon.messenger`
- Android app name: NEON
- FCM sender/project: [получить из Firebase Console]
- Минимальная версия: Android 6.0 (API 23)
- Разрешение уведомлений: POST_NOTIFICATIONS для Android 13+.

## Что требуется от владельца Firebase
1. Создать или выбрать Firebase project, который принадлежит владельцу NEON.
2. Добавить Android app с package name `app.neon.messenger`.
3. Скачать `google-services.json`.
4. Сохранить JSON как защищённый GitHub Actions secret `GOOGLE_SERVICES_JSON_BASE64` (base64 всего файла), а не коммитить в репозиторий.
5. Создать/проверить service account для Firebase Cloud Messaging HTTP v1.
6. Добавить JSON service account в Supabase Edge Function secret `FCM_SERVICE_ACCOUNT_JSON`.
7. Убедиться, что в Supabase есть отдельный случайный webhook secret для триггера Android push. Не использовать один секрет в клиентском приложении.

## Что будет в Android-коде
- Firebase Messaging SDK и Google Services Gradle plugin.
- Регистрация/обновление FCM token.
- Уведомление при получении сообщения в foreground/background.
- Канал уведомлений `neon_messages`.
- Переход по уведомлению к приложению.
- Runtime permission request на Android 13+.

## Безопасность
- Не присылать service account JSON, приватные ключи или keystore в чат.
- Не хранить секреты в GitHub tracked files.
- В релизе использовать постоянный signing keystore из GitHub Actions Secrets.
- Перед выпуском протестировать токен, foreground/background delivery, открытие уведомления и отзыв токена на реальном Android устройстве.

## Текущий статус
Серверные функции `push-register-android` и `push-dispatch-android` существуют. Android WebView пока не интегрирован с Firebase SDK. Без Firebase app config невозможно корректно собрать и проверить push end-to-end.
