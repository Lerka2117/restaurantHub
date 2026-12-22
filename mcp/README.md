# MCP RestaurantHub

Python 3.12, stdio, FastMCP и PostgreSQL. Поиск меню обращается к основной БД проекта. Операции заказов идут через API с проверкой токена и владельца. Сервер дополнительно проверяет, что через MCP отменяется только неоплаченный заказ.

Окружение: установите зависимости из requirements.txt. Для локального Docker Compose настройки по умолчанию указывают на PostgreSQL на порту 5548 и API на 8088. Для другой среды задайте RH_POSTGRES_DSN и RH_API_URL. Для запросов заказов используйте пользовательский RH_ACCESS_TOKEN (актуальный токен входа в учебный аккаунт). Храните переменные локально. Для доступа к удалённому API нужен HTTPS. Токен приглашать в запросе агента не нужно.

Inspector из официального пакета:

    npx @modelcontextprotocol/inspector --cli python mcp/server.py --method tools/list
    npx @modelcontextprotocol/inspector --cli python mcp/server.py --method tools/call --tool-name find_dishes --tool-arg query=авокадо

Для локального LLM-клиента добавьте сервер типа stdio с командой `python` и аргументом `/полный/путь/к/mcp/server.py`. В интерфейсе RestaurantHub есть раздел «Помощник» с инструкцией. Пример запроса: «Найди салат с авокадо в RestaurantHub и покажи ресторан и цену». Проверьте стоимость и статус на экране заказа.
