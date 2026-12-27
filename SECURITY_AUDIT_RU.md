# NEON — аудит безопасности (предварительный)

Дата: 27.12.2026  
Базовый commit: `0602625966568ce0b956fbfc361c69fd767725e6` (`main`)  
Рабочая ветка: `security/neon-hardening`

## Итог

Ветка содержит исправления клиентской части и проект SQL-hardening для отдельной проверки. Дополнительно выполнена read-only инспекция фактической схемы Supabase NEON и исходников шести активных Edge Functions. Production SQL не запускался, данные пользователей не читались и не менялись.

Обнаружена одна подтверждённая проблема высокого приоритета в правах UPDATE групповых сообщений. Подготовлен SQL-патч в `supabase/NEON_SECURITY_PHASE2_REVIEW.sql`, но он **не применён**. Также есть замечания по phone discovery, search_path, защите паролей и входному URL push-подписок.

Это не сертификат безопасности и не завершённый динамический pentest.

## Что исправлено в этой ветке

1. **Глобальный Realtime Presence** — в `app.js` все авторизованные клиенты подключались к одному общему каналу `neon-global-presence`. Это позволяло другим вошедшим пользователям потенциально видеть идентификаторы активных аккаунтов и получать broadcast-события. Глобальный канал и typing-broadcast отключены. Обновление `last_seen_at` раз в минуту сохранено. Живой статус «в сети» и «печатает» временно не показываются до настройки и тестирования приватных Realtime-каналов.
2. **Ошибка SQL-файла приватности** — в `supabase/NEON_PROFILE_PRIVACY.sql` исправлены незакрытая строка regex номера телефона и дублированный фрагмент после `COMMIT`. SQL в Supabase не запускался.
3. **HTTP-заголовки** — добавлен `vercel.json` с HSTS, запретом встраивания во фреймы, `nosniff`, ограничением Referrer и Permissions Policy. Фактическое присутствие заголовков на Preview ещё не подтверждено.
4. **Подмена полей в обращениях поддержки** — в `support.sql` обычный пользователь мог при создании тикета передать поля `status` и `admin_reply`. Добавлены column-level INSERT grants только для `user_id`, `category`, `subject`, `message`, а также явный revoke унаследованных INSERT grants. SQL не применялся к Supabase.
5. **Игнорирование локальных секретов** — добавлен `.gitignore` для `.env*`, ключей и локальных артефактов. Это не удаляет ранее закоммиченные секреты из истории Git.
6. **Групповые сообщения: проект исправления** — после read-only проверки фактических grants обнаружено, что роль `authenticated` имеет table-level UPDATE на `public.chat_group_messages`, включая `group_id`. Политика UPDATE проверяла только автора, поэтому автор мог переместить своё сообщение в другую группу. Добавлен отдельный SQL-патч: отозвать широкое UPDATE, оставить только UPDATE(body), а UPDATE/DELETE ограничить текущим членством в группе. Дополнительный поиск по `app.js` и `groups.js` не обнаружил клиентского пути редактирования групповых сообщений: `groups.js` читает/вставляет записи, но не вызывает UPDATE; `app.js` не обращается к `chat_group_messages`. Патч не применён.

## Результаты read-only проверки Supabase

Проверка выполнена через каталог PostgreSQL, метаданные и исходники Edge Functions. Содержимое пользовательских сообщений, телефонов, профилей и файлов не запрашивалось.

| Область | Результат | Комментарий |
|---|---|---|
| RLS в таблицах `public` | ✅ | На проверенных таблицах RLS включён. |
| Таблицы без RLS-политик | ℹ️ | `public.phone_search_limits`, `public.push_devices`, `neon_private.profile_search_rate_limits`. Отсутствие политик закрывает доступ через RLS для обычных ролей; это выглядит намеренно для служебных таблиц, но grants надо держать закрытыми. |
| Личные сообщения | ⚠️ | SELECT/INSERT ограничены участниками и отправителем. У роли `authenticated` сейчас нет UPDATE privilege на `public.messages`, несмотря на существующую UPDATE policy. |
| Групповые сообщения | ❌ → SQL-патч подготовлен | Подтверждён широкий UPDATE grant на `public.chat_group_messages`. Политика UPDATE не проверяла членство и не защищала `group_id`; возможна передача своего сообщения в чужую группу. См. SQL-файл ниже. |
| Storage buckets | ✅ | `neon-stories`, `neon-chat-files`, `neon-avatars` все имеют `public=false`. Policies ограничивают загрузку владельцем, чтение файлов участниками диалога, а аватары — владельцем/разрешённой видимостью. |
| Public views | ✅ | В схеме `public` views не обнаружены. |
| SECURITY DEFINER RPC | ⚠️ | Пять функций доступны authenticated: четыре имеют явную проверку `auth.uid()`; у `neon_set_phone` и `neon_get_my_phone` был изменяемый `search_path=public,auth`. В SQL-патч добавлено исправление этих двух функций. |
| Phone discovery | ⚠️ | `neon_set_phone` сохраняет переданный номер после проверки формата, но не доказывает владение номером через OTP/подтверждённый Auth phone. Возможна подмена телефонной записи. Требуется продуктовый выбор и verified-phone flow. |
| Leaked password protection | ⚠️ | Supabase Security Advisor сообщает, что проверка паролей по базе скомпрометированных паролей отключена. Включить в настройках Auth. |
| `pg_net` | ℹ️ | Расширение находится в схеме `public`. Перенос может затронуть триггеры/вызовы; автоматически не менялось. |
| Edge Function `admin-stats` | ✅* | `verify_jwt=true`, внутри вызывается `auth.getUser()`, затем сверяется фиксированный admin user ID до создания/использования service-role клиента. |
| Edge Functions регистрации push | ✅* | `push-register` и `push-register-android` требуют JWT и повторно проверяют пользователя через `auth.getUser()`; записи привязываются к `user.id`. |
| Edge Functions отправки push | ⚠️ → исправление в ветке | `verify_jwt=false`, но обе функции проверяют отдельный `x-neon-hook-secret`. В ветке добавлена проверка HTTPS, userinfo/fragment/порта и allowlist push-provider hostname при регистрации и непосредственно перед отправкой. Неизвестные/старые endpoint будут отклоняться, а невалидные старые подписки удаляться при обработке. Реальные endpoint iPhone/Android и поведение удаления ещё нужно проверить на тестовых подписках до deployment. |
| Telegram webhook | ⚠️ → исправление в ветке | Ветка переводит установку webhook на POST с отдельным заголовком `x-neon-setup-secret` и отдельным `TELEGRAM_SETUP_SECRET`; входящий webhook продолжает проверять `x-telegram-bot-api-secret-token`. До deployment нужно задать новый env secret и проверить настройку webhook. |
| XSS / сессии | ⚠️ | Полный аудит DOM sinks и динамических сценариев не завершён. SPA использует стандартное клиентское хранение сессии Supabase; XSS остаётся важным риском. |
| Секреты в Git history | — | Полный скан истории Git и собранных bundle/source maps не выполнен. Значения секретов не извлекались. |

`* Проверена логика текущего исходника Edge Function через Supabase; живые вызовы с тестовыми JWT не выполнялись.`

## Подготовленный SQL-патч

Файл: `supabase/NEON_SECURITY_PHASE2_REVIEW.sql`

Он:
- отзывает широкие UPDATE-права на `chat_group_messages`;
- оставляет authenticated право менять только `body`;
- требует членство в группе для редактирования и удаления собственного сообщения;
- переводит `neon_set_phone` и `neon_get_my_phone` на пустой `search_path` с квалифицированными именами.

**Не выполнять на production до отдельного review и теста на отдельном Supabase-проекте.** После применения на тестовом проекте нужно проверить редактирование/удаление своего сообщения, невозможность менять `group_id` и невозможность редактировать/удалять после выхода из группы.

## Ограничения и следующие шаги

- Не проводились атаки на production, не запускались DDL и миграции, не менялись данные, политики, buckets, Auth settings или Edge Functions.
- Нужен отдельный Supabase test project для проверки RLS/IDOR двумя тестовыми аккаунтами.
- Нужно решить, как NEON подтверждает владение номером телефона. Пока этого нет, phone discovery нельзя считать надёжным доказательством личности.
- Для Telegram перед deployment нужно задать отдельный `TELEGRAM_SETUP_SECRET` в Supabase Secrets и проверить POST-настройку webhook.
- Нужно проверить реальные Web Push endpoint iPhone/Android на тестовых подписках; расширять allowlist только для подтверждённых официальных провайдеров.
- Нужно включить Leaked Password Protection в Supabase Auth.
- Нужна отдельная проверка реальных HTTP headers и endpoint probes на Vercel Preview.
- Полный скан истории Git, bundle/source maps, Realtime authorization и динамические IDOR-тесты остаются открытыми.
- Старый `NEON_BACKEND_FIX.sql` создаёт публичное чтение аватаров. Не запускать его повторно поверх текущей базы: он может вернуть публичный доступ к аватарам. Поздний `supabase/NEON_AVATAR_PRIVACY_LOCKDOWN.sql` закрывает bucket.

## CI и Preview

- GitHub Actions `Validate NEON`: **успешно** на коммите `a9eb0f25fcd8cd71b77072c30efac04a081ca41b` (run #347): JavaScript syntax, Deno type-check трёх Edge Functions и `git diff --check` прошли.
- Vercel Preview для ветки `security/neon-hardening`: deployment state **READY** для коммита `a9eb0f25fcd8cd71b77072c30efac04a081ca41b`.
- Проверка HTTP-заголовков в реальном ответе Preview пока не подтверждена; открытие URL через используемый web-инструмент недоступно.
- Preview alias: `https://neon-git-security-neon-hardening-neon-a685.vercel.app`.
- Содержимое Preview и HTTP-заголовки браузерным fetch подтвердить не удалось.


## Подготовленные изменения Edge Functions (только ветка Git)

Добавлены исходники для review:
- `supabase/functions/push-register/index.ts` — регистрация Web Push принимает только HTTPS endpoint без userinfo/fragment и нестандартного порта, с hostname из allowlist: `fcm.googleapis.com`, `push.services.mozilla.com`, `push.apple.com`, `notify.windows.com` (включая их поддомены). Неизвестные провайдеры будут отклоняться до добавления в allowlist после проверки.
- `supabase/functions/push-dispatch/index.ts` — повторная проверка endpoint непосредственно перед сетевым запросом. Старые записи с endpoint вне allowlist удаляются из таблицы подписок при обработке доставки; это поведение требует отдельного теста на тестовых подписках перед deployment.
- `supabase/functions/kuzbass-news-bot/index.ts` — настройка webhook перенесена с GET query string на POST + заголовок `x-neon-setup-secret`; добавлен отдельный env secret `TELEGRAM_SETUP_SECRET`. Входящий Telegram webhook по-прежнему проверяет `x-telegram-bot-api-secret-token` и `TELEGRAM_WEBHOOK_SECRET`.

**Важно:** файлы добавлены в Git-ветку, но активные Supabase Edge Functions не обновлялись. Для Telegram перед будущим deployment нужно создать отдельный случайный `TELEGRAM_SETUP_SECRET` в Supabase Secrets и выполнить настройку webhook POST-запросом с заголовком. Старый GET-вызов `?setup=...` в новой версии больше не работает. Не менять текущие Supabase secrets и не деплоить до проверки.

Allowlist намеренно строгий. Перед выпуском надо проверить реальные endpoint URL на используемых iPhone/Android браузерах и расширить список только при наличии документированного официального push-provider hostname. Native Android push function `push-register-android` не менялась.

## Безопасные правила продолжения

- Не сливать PR в `main`, не публиковать production deployment и не запускать SQL без отдельного подтверждения владельца.
- Если полный secret scan обнаружит ключ, владелец должен перевыпустить соответствующий ключ; удаление из текущего файла не делает старый ключ безопасным.
