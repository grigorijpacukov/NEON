# NEON v6 — отчёт изменений и проверок

Дата: 18.12.2026
Supabase project: NEON (`jqxaqqikervjyvizfnmn`, `eu-west-1`).

## Реализовано в коде
- Отправка изображений и файлов через Supabase Storage.
- Приватные подписанные ссылки на скачивание вложений.
- Отображение изображений и ссылок на документы в истории сообщений.
- Realtime Presence для онлайн/оффлайн статуса.
- Broadcast-событие typing для индикатора «печатает…».
- Обновление `last_seen_at` периодически и при уходе вкладки в фон.
- Время отправки сообщений.
- Service Worker cache обновлён до `neon-v8`.

## Изменения в Supabase подтверждены запросами
- `profiles.last_seen_at` (timestamptz).
- `messages.message_type`, `file_path`, `file_name`, `file_mime`, `file_size`.
- Ограничение `message_type` значениями text/image/file.
- Приватный bucket `neon-chat-files`, лимит 15 МБ и разрешённые MIME-типы.
- Storage policies: пользователь загружает в собственную папку; читать файл может владелец или участник переписки; удалять может владелец.
- Storage bucket и политики проверены SQL-запросами.
- Supabase Issues: security/performance/health checks complete, issues отсутствуют.

## Локальные проверки
- `node --check app.js` — успешно.
- `node --check sw.js` — успешно.
- HTML parser — успешно.
- Архив проверен `unzip -t`.

## Что не выдаём за протестированное
- End-to-end отправка фото/документов двумя реальными аккаунтами.
- Presence и typing в двух параллельных браузерных сессиях.
- Обновление GitHub Pages: GitHub connector не подключён, production-сайт не изменялся.


## v7 дополнительно
- Добавлены UI аудио-/видеозвонков, WebRTC peer connection и Supabase Realtime signaling.
- Добавлены browser notifications при открытом приложении (после разрешения пользователя).
- Добавлен SQL `NEON_CALLS_V7.sql`; схема применена к Supabase напрямую.
- Не проверено: реальный звонок между двумя устройствами, поведение через разные NAT, уведомления в фоне/при закрытом приложении. Для надёжных звонков нужен TURN; для фоновых push нужны VAPID и серверная отправка.


## Итоговая проверка сборки v7
- `node --check app.js` и `node --check sw.js`: успешно.
- HTML parsing: успешно.
- SQL-таблица `call_signals`, RLS SELECT/INSERT policies и публикация Realtime проверены запросами к проекту.
- Supabase Issues: warnings отсутствуют.
- Нет проверки реального звонка между двумя устройствами; для корректного прохождения разных NAT может понадобиться TURN.
- Уведомления реализованы через Notification API при открытом приложении; фоновые push без VAPID/серверного отправителя не заявляются.
