export function menuUrl(restaurantId, query = '') {
  const params = new URLSearchParams({ restaurantId: String(restaurantId) });
  if (query.trim()) params.set('q', query.trim());
  return '/api/v1/menu?' + params;
}

export async function getJson(url, signal) {
  const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Не удалось загрузить данные');
  return response.json();
}

export function priceLabel(value) {
  return new Intl.NumberFormat('ru-BY', { style: 'currency', currency: 'BYN' }).format(value);
}
