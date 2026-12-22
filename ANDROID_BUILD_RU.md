# Push-уведомления NEON: настройка и проверка

NEON использует две нативные схемы доставки:

- **iPhone / веб-PWA:** Web Push, Service Worker и VAPID. На iPhone открой NEON в Safari, добавь на экран «Домой», запусти с иконки и нажми кнопку уведомлений в NEON.
- **Android APK:** Firebase Cloud Messaging (FCM) через нативную Android-оболочку WebView.

Сервер отправляет только нейтральное уведомление «Вам пришло новое сообщение». Текст и содержимое переписки в push не передаются.

## 1. Firebase для Android

1. Создай проект в Firebase Console.
2. Добавь Android-приложение с package name **app.neon.messenger**.
3. Включи Firebase Cloud Messaging API (HTTP v1).
4. Скачай файл `google-services.json`.
5. В GitHub открой Settings → Secrets and variables → Actions → New repository secret.
6. Название секрета: `GOOGLE_SERVICES_JSON_BASE64`. Значение — содержимое файла, закодированное в Base64. На компьютере: `base64 -w 0 google-services.json`. Сам файл в репозиторий не загружать.
7. В Google Cloud создай service account с правом отправки Firebase Cloud Messaging и скачай JSON-ключ.
8. В Supabase открой Project Settings → Edge Functions → Secrets и добавь секрет:
   - Name: `FCM_SERVICE_ACCOUNT_JSON`
   - Value: полное содержимое JSON-ключа service account.

Не отправляй JSON-ключи в чат и не добавляй их в GitHub. Они дают серверу право отправлять push.

## 2. Сборка APK

После добавления GitHub-секрета:
1. Открой GitHub → Actions → Build NEON Android APK.
2. Нажми Run workflow.
3. После успешной сборки скачай artifact `NEON-Android-debug`.
4. Установи APK на Android, войди в NEON и нажми значок уведомлений.
5. Разреши уведомления Android. После этого FCM-токен зарегистрируется на сервере.

APK использует Google Play Services. На Android-устройстве должны быть установлены и доступны сервисы Google Play.

## 3. iPhone / веб-версия

1. Открой сайт NEON именно в Safari.
2. Поделиться → На экран «Домой».
3. Запусти NEON с новой иконки на экране «Домой».
4. Войди в аккаунт и нажми значок уведомлений.
5. Разреши отправку уведомлений.

Обычная вкладка Safari не является установленным веб-приложением и не подходит для Web Push на iPhone. Требуется iOS/iPadOS 16.4 или новее.

## 4. Что уже настроено на сервере

- Edge Function `push-register` — регистрация Web Push-подписок и выдача публичного VAPID-ключа.
- Edge Function `push-dispatch` — отправка Web Push после нового личного сообщения.
- Edge Function `push-register-android` — регистрация Android FCM-токена.
- Edge Function `push-dispatch-android` — отправка через FCM HTTP v1.
- Триггеры БД вызывают обе серверные функции после вставки личного сообщения.
- Просроченные Web Push-подписки и недействительные FCM-токены удаляются при ответе провайдера о недействительности.

## 5. Проверка перед релизом

Проверить минимум четыре сценария:
- iPhone PWA закрыто → отправить сообщение с другого аккаунта.
- iPhone PWA открыто → отправить сообщение с другого аккаунта.
- Android APK закрыт/в фоне → отправить сообщение с другого аккаунта.
- Android APK открыт → отправить сообщение с другого аккаунта.

Проверить также отказ в разрешении, выход из аккаунта, повторную регистрацию после переустановки и отсутствие текста сообщений в payload push.

**Важно:** серверная Android-отправка уже подключена к триггеру, но не сможет отправлять сообщения до добавления `FCM_SERVICE_ACCOUNT_JSON` в Supabase и Firebase-конфигурации в GitHub Actions. Реальная доставка должна быть подтверждена на физических устройствах.
