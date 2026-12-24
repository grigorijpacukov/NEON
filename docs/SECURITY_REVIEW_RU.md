# NEON — результаты проверки безопасности Supabase

Дата проверки: 24.12.2026. Проект: jqxaqqikervjyvizfnmn.

## Подтверждённые наблюдения

- Проект находится в eu-west-1 (Ирландия).
- RLS включён на таблицах public, но отдельные внутренние таблицы не имеют политик. Это закрывает доступ через RLS, однако отсутствие явных GRANT/REVOKE всё равно нужно проверить.
- Security Advisor выявил пять SECURITY DEFINER RPC, доступных authenticated.
- neon_get_my_phone и neon_set_phone могут использовать SECURITY INVOKER, так как таблица phone_directory имеет owner-scoped RLS policies. Подготовлено в NEON_SECURITY_HARDENING_DRAFT.sql.
- neon_find_by_phone, neon_get_public_profiles и neon_search_profiles используют SECURITY DEFINER для доступа к закрытым данным/лимитам. В их телах есть проверка auth.uid(), лимиты и фильтрация приватности. Их нельзя отключать до замены клиентских сценариев.
- pg_net размещён в public. Перемещать расширение без проверки ссылок на net.http_post нельзя.
- Leaked password protection отключена; текущий тариф проекта не предоставляет переключатель. Это ограничение плана, а не исправление кодом.
- Android push Edge Functions существуют. push-dispatch-android отключает JWT-проверку, но проверяет отдельный секрет заголовка; секрет должен оставаться только серверным и быть достаточно случайным.

## Проверки перед применением SQL

1. Развернуть тестовый проект/окружение в российском регионе у выбранного провайдера.
2. Прогнать SQL и проверить RPC от authenticated, anon и service_role.
3. Проверить RLS на каждой exposed table и Storage bucket policies.
4. Убедиться, что ни одна клиентская сборка не содержит service_role key, Firebase service account или webhook secret.
5. Повторно запустить Supabase Security Advisor и сравнить findings.
6. Провести negative tests: чужой профиль, чужой номер, чужие push tokens, чужие вложения и попытка менять owner id.

## Непроверенные области

- Полный ручной тест межпользовательских сценариев.
- Проверка содержимого резервных копий, логов и всех внешних обработчиков.
- Проверка Storage policies на все пути загрузки/чтения/удаления.
- Android runtime permissions и push на реальном устройстве.
- Юридическая проверка локализации и договоров обработчиков.
