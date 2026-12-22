# Push-уведомления NEON

В NEON используются две схемы доставки:

- **iPhone / веб-версия:** Web Push, Service Worker и VAPID.
- **Android APK:** Firebase Cloud Messaging (FCM) через нативную Android-оболочку WebView.

Сервер отправляет только нейтральное уведомление «Вам пришло новое сообщение». Текст переписки в push не передаётся.

## iPhone: включение Web Push

1. Открой NEON в Safari на iPhone.
2. Нажми «Поделиться» → «На экран Домой».
3. Запусти NEON с новой иконки на экране «Домой».
4. Войди в аккаунт и нажми значок уведомлений в NEON.
5. Разреши отправку уведомлений.

Требуется iOS/iPadOS 16.4 или новее. Обычная вкладка Safari не поддерживает Web Push для NEON: приложение нужно установить на экран «Домой».

На сервере уже существуют функции регистрации/отправки Web Push, VAPID-ключи хранятся в Supabase Vault, триггеры включены для личных и групповых сообщений. Осталось проверить доставку на реальном iPhone.

## Android: Firebase

1. Открой Firebase Console и создай проект.
2. Добавь Android-приложение с package name **app.neon.messenger**.
3. Включи Firebase Cloud Messaging API (HTTP v1).
4. Скачай файл `google-services.json`.
5. В GitHub открой репозиторий NEON → Settings → Secrets and variables → Actions → New repository secret.
6. Название секрета: `GOOGLE_SERVICES_JSON`. Значение — полное содержимое файла `google-services.json`. Сам файл в репозиторий не загружай.
7. В Google Cloud создай service account с правом отправки Firebase Cloud Messaging и скачай JSON-ключ.
8. В Supabase открой Project Settings → Edge Functions → Secrets и добавь:
   - Name: `FCM_SERVICE_ACCOUNT_JSON`
   - Value: полное содержимое JSON-ключа service account.

Не отправляй эти JSON-ключи в чат и не добавляй их в GitHub как обычные файлы. Используй только защищённые Secrets.

## Сборка Android APK

После добавления секретов:
1. Открой GitHub → Actions → Build NEON Android APK.
2. Нажми Run workflow.
3. После успешной сборки скачай artifact `NEON-Android-debug`.
4. Установи APK на Android, войди в NEON и нажми значок уведомлений.
5. Разреши уведомления Android. FCM-токен зарегистрируется на сервере.

Для FCM на устройстве должны быть доступны Google Play Services.

## Что уже настроено на сервере

- `push-register` — регистрация Web Push-подписок и выдача публичного VAPID-ключа.
- `push-dispatch` — отправка Web Push.
- `push-register-android` — регистрация Android FCM-токена.
- `push-dispatch-android` — отправка через FCM HTTP v1; функция развёрнута и поддерживает личные и групповые чаты.
- Триггеры БД вызывают Web Push и Android dispatch после новых личных и групповых сообщений.
- Недействительные токены и подписки удаляются после ответов провайдера об их недействительности.

## Обязательные проверки перед релизом

- iPhone PWA закрыто → отправить сообщение с другого аккаунта.
- iPhone PWA открыто → отправить сообщение с другого аккаунта.
- Android APK закрыт/в фоне → отправить сообщение с другого аккаунта.
- Android APK открыт → отправить сообщение с другого аккаунта.
- Проверить отказ в разрешении, выход из аккаунта и повторную регистрацию после переустановки.

**Статус:** серверная основа Web Push и FCM подключена. Android APK ещё требует Firebase-конфигурации и сборки. Доставка на физических устройствах пока не подтверждена.
