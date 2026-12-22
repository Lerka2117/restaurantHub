export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function menuUrl(restaurantId, query = '') {
  const params = new URLSearchParams({ restaurantId: String(restaurantId) });
  if (query.trim()) params.set('q', query.trim());
  return '/api/v1/menu?' + params;
}

export async function request(url, { signal, token, body, method = 'GET', key } = {}) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (key) headers['Idempotency-Key'] = key;
  const response = await fetch(url, { signal, method, headers, body: JSON.stringify(body) });
  if (response.status === 204) return null;
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, json?.message ?? 'Сервис временно недоступен.');
  return json;
}

export function priceLabel(value) {
  return new Intl.NumberFormat('ru-BY', { style: 'currency', currency: 'BYN' }).format(value);
}

export function changeQuantity(items, id, delta) {
  const quantities = new Map(items.map(item => [item.menuItemId, item.quantity]));
  const quantity = (quantities.get(id) ?? 0) + delta;
  if (quantity > 99) throw new Error('В заказе может быть до 99 порций блюда.');
  if (quantity <= 0) quantities.delete(id);
  else quantities.set(id, quantity);
  return [...quantities].map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
}

export const orderLabels = {
  PENDING_PAYMENT: 'Ожидает оплаты', PAID: 'Оплачен (демо)', ACCEPTED: 'Принят',
  COOKING: 'Готовится', READY: 'Готов к выдаче', COMPLETED: 'Получен', CANCELLED: 'Отменён',
};
