"""Read the PostgreSQL menu and forward private order actions to the authenticated API."""
import json
import os
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from mcp.server.fastmcp import FastMCP
from psycopg import connect
from psycopg.rows import dict_row

mcp = FastMCP("RestaurantHub")
DSN = os.getenv("RH_POSTGRES_DSN", "postgresql://restauranthub:local-development@127.0.0.1:5549/restauranthub")
BASE = os.getenv("RH_API_URL", "http://127.0.0.1:8089/api/v1").rstrip("/")
TOKEN = os.getenv("RH_ACCESS_TOKEN")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def customer_api(path, body=None):
    if not TOKEN:
        raise ValueError("Для заказов задайте RH_ACCESS_TOKEN учебного аккаунта")
    target = urlsplit(BASE)
    if target.scheme != "https" and not (target.scheme == "http" and target.hostname in {"127.0.0.1", "localhost", "::1"}):
        raise ValueError("Для удалённого API требуется HTTPS")
    headers = {"Authorization": f"Bearer {TOKEN}", "Accept": "application/json"}
    payload = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        payload = json.dumps(body).encode()
    try:
        with build_opener(NoRedirect).open(Request(BASE + path, data=payload, headers=headers), timeout=12) as result:
            return json.load(result)
    except HTTPError as error:
        raise ValueError(f"API отклонил запрос (HTTP {error.code})") from None


@mcp.tool()
def find_dishes(query: str, restaurant_id: int | None = None) -> list[dict]:
    """Поиск по названию в опубликованных меню. Цены в BYN."""
    if len(query) > 150 or (restaurant_id is not None and restaurant_id < 1):
        raise ValueError("Недопустимый фильтр")
    sql = """
        SELECT m.id, d.name, r.name AS restaurant, m.price::text AS price_byn
        FROM menu_item AS m JOIN dish AS d ON m.dish_id=d.id
        JOIN restaurant AS r ON m.restaurant_id=r.id
        WHERE r.published AND m.available AND strpos(lower(d.name),lower(%s)) > 0
    """
    # Empty query requests the first 25 catalog entries.
    params = [query.strip()]
    if restaurant_id is not None:
        sql += " AND r.id=%s"
        params.append(restaurant_id)
    with connect(DSN, row_factory=dict_row, connect_timeout=5) as db:
        return db.execute(sql + " ORDER BY m.id LIMIT 25", params).fetchall()


@mcp.tool()
def track_order(order_id: int) -> dict:
    """Прочитать статус заказа владельца текущей сессии."""
    if order_id < 1:
        raise ValueError("Недопустимый номер заказа")
    return customer_api(f"/orders/{order_id}")


@mcp.tool()
def cancel_order(order_id: int, reason: str, confirmed: bool = False) -> dict:
    """Отменить неоплаченный заказ после явного подтверждения владельцем."""
    if not confirmed or not 1 <= len(reason.strip()) <= 250:
        raise ValueError("Укажите причину и получите явное подтверждение")
    if track_order(order_id)["status"] != "PENDING_PAYMENT":
        raise ValueError("Через MCP можно отменить только неоплаченный заказ")
    return customer_api(f"/orders/{order_id}/cancel", {"reason": reason.strip(), "unpaidOnly": True})


@mcp.resource("catalog://menu")
def catalog() -> str:
    return json.dumps(find_dishes(""), ensure_ascii=False)


@mcp.resource("orders://recent")
def recent() -> str:
    return json.dumps(customer_api("/orders")[:5], ensure_ascii=False)


@mcp.resource("policy://cancellation")
def policy() -> str:
    return "Для отмены неоплаченного заказа требуется явное подтверждение владельца. Возврат учебной оплаты доступен в интерфейсе заказов."


@mcp.prompt()
def order_support(order_id: int) -> str:
    return f"Прочитай policy://cancellation. Перечисли статус заказа {order_id} через track_order. Запроси явное подтверждение до отмены."


if __name__ == "__main__":
    mcp.run(transport="stdio")
