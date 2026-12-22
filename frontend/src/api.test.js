import assert from 'node:assert/strict';
import { test } from 'node:test';
import { menuUrl, priceLabel } from './api.js';

test('builds the contract URL and encodes a search phrase', () => {
  const result = new URL(menuUrl(2, '  паста & сыр  '), 'https://restaurant.example');
  assert.equal(result.pathname, '/api/v1/menu');
  assert.equal(result.searchParams.get('restaurantId'), '2');
  assert.equal(result.searchParams.get('q'), 'паста & сыр');
});

test('omits empty queries', () => {
  assert.equal(menuUrl(1, ' '), '/api/v1/menu?restaurantId=1');
});

test('formats a price with two decimal places', () => {
  assert.match(priceLabel(14.5), /14[,.]50/);
});

test('changes quantities without mutating the server snapshot', async () => {
  const { changeQuantity } = await import('./api.js');
  const previous = [{menuItemId: 1, quantity: 1}];
  assert.deepEqual(changeQuantity(previous, 1, -1), []);
  assert.deepEqual(changeQuantity(previous, 2, 1), [...previous, {menuItemId: 2, quantity: 1}]);
  assert.equal(previous[0].quantity, 1);
  assert.throws(() => changeQuantity([{menuItemId: 1, quantity: 99}], 1, 1));
});
