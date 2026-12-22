# RestaurantHub — лабораторная работа № 8

Веб и устанавливаемая мобильная PWA для заказа блюд навынос. Реализованы регистрация, вход и выход, каталог, корзина, оформление, учебная оплата и отмена. Есть API и экраны сотрудника, администратора и менеджера. Используются исходники и контракт предыдущих работ.

## Запуск

Выполните `docker compose up --build -d --wait` в корне. Веб открывается на http://localhost:8088/, PWA — на http://localhost:8088/mobile.html, OpenAPI — на http://localhost:8088/openapi.json. Контроль базы — http://localhost:8088/api/v1/health. PostgreSQL доступен локально на 5548. Остановить контейнеры можно командой `docker compose down`.

При запуске вне Docker задайте `PORT=8088` и `DB_URL=jdbc:postgresql://localhost:5548/restauranthub`, выполните `mvn -f backend/pom.xml spring-boot:run`, затем `npm --prefix frontend ci` и `npm --prefix frontend run dev`.

## API и роли

Операции и схемы описаны в docs/openapi.json. Коллекция в docs/RestaurantHub.postman_collection.json проверяет сценарий покупателя. Пароли хранятся как BCrypt, токен сессии ограничен двумя часами и хранится в PostgreSQL. Выход аннулирует токен. Для служебного доступа владелец учебной базы назначает роли штатной административной операцией напрямую в PostgreSQL. Для сотрудника также заполняется employee.restaurant_id. Саморегистрация всегда создаёт покупателя.

Платежи DEMO и возвраты учебные. Подтверждение платежа по /payments/callback использует заданный в конфигурации PAYMENT_CALLBACK_TOKEN. Маршрут сверяет сумму, статус и идентификатор уже созданного учебного платежа.

## MCP, тесты и публикация

Локальное подключение и команды официального Inspector описаны в mcp/README.md. В приложении есть раздел «Помощник». В развёрнутом приложении сам MCP-сервер запускается у пользователя по stdio.

Запускайте `npm --prefix frontend run lint`, `npm --prefix frontend test` и `npm --prefix frontend run build`. Для уже поднятого локального API выполните `RH_API_URL=http://localhost:8088/api/v1 python3 scripts/test-api.py`. Для тестов служебных ролей установите mcp/requirements.txt и дополнительно задайте RH_TEST_DSN отдельной тестовой базы. GitHub Actions запускает проверки с PostgreSQL и собирает образ лишь после их прохождения.

Vercel собирает из корневого Dockerfile. Для отдельного проекта ЛР №8 используется ветка lab8, Container Runtime, PORT=8080 и отдельная база PostgreSQL через интеграцию Neon. Приложение использует DATABASE_URL из окружения и проверяет TLS-сертификат. Секреты из окружения не включаются в Git.

Трассировка требований и журнал ИИ находятся в docs/technical-assignment.md и docs/ai-process.md. Фактические результаты проверок сохраняются в evidence/.
