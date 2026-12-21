"""Integration suite against a running RestaurantHub and PostgreSQL."""
import json
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from uuid import uuid4

BASE = os.environ.get('RH_API_URL', 'http://127.0.0.1:8080/api/v1')


class API(unittest.TestCase):
    def request(self, method, path, status, body=None, token=None, key=None):
        headers = {'Accept': 'application/json'}
        if token:
            headers['Authorization'] = f'Bearer {token}'
        if key:
            headers['Idempotency-Key'] = key
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers['Content-Type'] = 'application/json'
        request = Request(BASE + path, data=data, method=method, headers=headers)
        try:
            response = urlopen(request, timeout=10)
        except HTTPError as error:
            response = error
        with response:
            payload = json.loads(response.read())
            self.assertEqual(response.status, status, (method, path, payload))
            return payload

    def account(self):
        credentials = {'email': f'lab7-{uuid4().hex}@example.test', 'password': 'lab7-fixture-pass'}
        self.assertEqual(self.request('POST', '/auth/register', 201, credentials)['role'], 'CUSTOMER')
        token = self.request('POST', '/auth/login', 200, credentials)['accessToken']
        return credentials, token

    def filled_cart(self, token):
        return self.request('PUT', '/cart', 200, {'restaurantId': 1,
            'items': [{'menuItemId': 1, 'quantity': 2}]}, token)

    def test_database_and_catalog(self):
        self.assertEqual(self.request('GET', '/health', 200)['status'], 'UP')
        self.assertEqual([x['id'] for x in self.request('GET', '/restaurants', 200)], [1, 2])
        query = urlencode({'restaurantId':1, 'q':'авокадо', 'categoryId':1, 'maxPrice':15})
        menu = self.request('GET', '/menu?' + query, 200)
        self.assertEqual([x['name'] for x in menu], ['Салат с авокадо'])
        self.assertIn('Авокадо', self.request('GET', '/menu/1', 200)['ingredients'])
        self.request('GET', '/menu/987654', 404)
        self.request('GET', '/menu', 400)
        self.request('GET', '/menu?restaurantId=1&maxPrice=-5', 400)

    def test_authentication(self):
        self.assertEqual(self.request('GET', '/cart', 401)['code'], '401')
        self.request('GET', '/orders', 401, token='bad-token')
        self.request('POST', '/auth/register', 400, {'email': 'n/a', 'password': 'short'})
        credentials, _ = self.account()
        self.request('POST', '/auth/register', 409, credentials)
        self.request('POST', '/auth/login', 401, {**credentials, 'password':'wrong-password'})

    def test_cart_validation_is_atomic(self):
        _, token = self.account()
        cart = self.filled_cart(token)
        self.assertEqual(cart['total'],29)
        self.request('PUT', '/cart', 409, {'restaurantId':1,'items':[{'menuItemId':2,'quantity':1}]}, token)
        self.request('PUT', '/cart', 400, {'restaurantId':1,'items':[{'menuItemId':1,'quantity':0}]}, token)
        self.request('PUT', '/cart', 400, {'restaurantId':1,'items':[None]}, token)
        self.request('PUT', '/cart', 400, {'restaurantId':1,
            'items':[{'menuItemId':1,'quantity':1},{'menuItemId':1,'quantity':2}]}, token)
        self.assertEqual(self.request('GET', '/cart', 200, token=token),cart)

    def test_order_payment_refund_and_owner(self):
        _, token = self.account()
        _, stranger = self.account()
        cart = self.filled_cart(token)
        self.request('POST', '/orders', 400, {'cartId':cart['id']}, token)
        order = self.request('POST', '/orders', 201, {'cartId':cart['id']}, token, 'replay')
        self.assertEqual(order['status'],'PENDING_PAYMENT')
        self.assertEqual(order['total'],29)
        self.assertEqual(self.request('POST', '/orders', 201, {'cartId':cart['id']}, token,'replay')['id'],order['id'])
        self.assertEqual(self.request('GET', '/cart', 200, token=token)['items'],[])
        self.request('POST', '/orders', 409, {'cartId':cart['id']}, token, 'empty')
        self.request('POST', '/orders', 404, {'cartId':cart['id']+100000}, token, 'replay')
        path = '/orders/' + str(order['id'])
        self.request('GET', path, 404, token=stranger)
        self.request('POST', path+'/cancel', 404, {'reason':'other'}, stranger)
        self.request('POST', path+'/payments', 400, {'method':'CARD'}, token)
        self.assertEqual(self.request('POST', path+'/payments', 201, {'method':'DEMO'}, token)['status'],'SUCCESS')
        self.request('POST', path+'/payments', 409, {'method':'DEMO'}, token)
        self.assertEqual(self.request('GET', path, 200, token=token)['status'],'PAID')
        self.assertEqual(self.request('POST', path+'/cancel', 200, {'reason':'Проверка'}, token)['refundStatus'],'SUCCESS')
        self.request('POST', path+'/cancel', 409, {'reason':'Повтор'}, token)
        self.assertEqual(self.request('GET', '/orders', 200, token=token)[0]['status'],'CANCELLED')
        self.assertEqual(self.request('GET', '/orders', 200, token=stranger),[])

    def test_concurrent_replay_and_unpaid_cancellation(self):
        _, token = self.account()
        cart = self.filled_cart(token)
        def create(_):
            return self.request('POST','/orders',201,{'cartId':cart['id']},token,'same-key')['id']
        with ThreadPoolExecutor(max_workers=2) as pool:
            first, second = pool.map(create, range(2))
        self.assertEqual(first, second)
        orders = self.request('GET','/orders',200,token=token)
        self.assertEqual(len(orders),1)
        result = self.request('POST', f'/orders/{first}/cancel', 200, {'reason':'Передумал'}, token)
        self.assertEqual(result['refundStatus'],'NOT_REQUIRED')


if __name__ == '__main__':
    unittest.main(verbosity=2)
