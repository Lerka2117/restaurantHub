# Автотесты RestaurantHub

Playwright Test, Node 24, Ajv, axe-core, PostgreSQL и k6. Page Objects размещены в pages, сценарии в specs, предусловия в fixture.js, очистка и назначение тестовой роли в database.js. Playwright изолирует сессии по контекстам. Закреплён Linux-образ для визуальных эталонов.

## Запуск локально
Из корня проекта:
```sh
docker compose up -d --build --wait
npm ci --prefix tests
cd tests
cp .env.example .env
npx playwright install chromium firefox
npm test -- --project=chromium --project=firefox --project=mobile --project=api
npm test -- --project=chromium --headed --grep UI-30
npm test -- --project=firefox --grep UI-34
npm test -- --project=chromium --ui
npm run report
```
Запуск по умолчанию headless. Для Linux-контейнера, включая UI-41 и UI-42, выполнить из корня:
```sh
docker run --rm --network restauranthub-lab9_default \
  -v "$PWD/tests:/qa" -w /qa -e UPSTREAM=http://app:8080 \
  -e QA_DSN=postgresql://restauranthub:local-development@db:5432/restauranthub \
  mcr.microsoft.com/playwright:v1.58.2-noble node docker-run.js
docker run --rm --network restauranthub-lab9_default -i -e BASE_URL=http://app:8080 \
  grafana/k6:1.6.1 run - < tests/menu-smoke.js
```
Изменения эталонов проверяются глазами и принимаются отдельно через --update-snapshots. Отчёт HTML, JUnit XML и JSON появляются в tests/artifacts. При отказе доступны screenshot, trace, видео и снимок дерева элементов. Отчёт группирует по проектам и результатам, дефекты помечены D01–D03. CI возвращает ошибку для failed и flaky. `docker compose down -v` удаляет локальную учебную базу ЛР №9 вместе с её данными.

BASE_URL — тестовый HTTP-адрес. QA_DSN — подключение только к выделенной тестовой БД. QA_PASSWORD — пароль генерируемого аккаунта, QA_TIMEOUT — время теста в миллисекундах, QA_WORKERS — число процессов. В CI обязательна та же схема Docker. Использовать эту конфигурацию с production-базой не следует.
