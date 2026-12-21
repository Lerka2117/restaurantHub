"""Generate the Postman collection for the supported API operations."""
import json
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'docs' / 'RestaurantHub.postman_collection.json'
ROOT = '{{baseUrl}}'
CREDENTIALS = {'email':'{{email}}','password':'{{password}}'}


def event(kind, lines):
    return {'listen':kind, 'script':{'type':'text/javascript','exec':lines}}


def request(title, method, path, status, *, body=None, token=False, key=False, checks=(), pre=()):
    headers = [{'key':'Accept','value':'application/json'}]
    if token:
        headers.append({'key':'Authorization','value':'Bearer {{accessToken}}'})
    if key:
        headers.append({'key':'Idempotency-Key','value':'{{requestKey}}'})
    req = {'method':method,'header':headers,'url':ROOT+path}
    if body is not None:
        headers.append({'key':'Content-Type','value':'application/json'})
        req['body']={'mode':'raw','raw':json.dumps(body,ensure_ascii=False,indent=2).replace('"{{cartId}}"','{{cartId}}'),
                     'options':{'raw':{'language':'json'}}}
    events = [event('test',[f'pm.test("HTTP {status}", () => pm.response.to.have.status({status}));',*checks])]
    if pre:
        events.insert(0,event('prerequest',list(pre)))
    return {'name':title,'request':req,'event':events}


items = [
    request('Состояние сервиса','GET','/health',200,checks=['pm.test("PostgreSQL UP", () => pm.expect(pm.response.json().status).to.eql("UP"));']),
    request('Рестораны','GET','/restaurants',200),
    request('Меню ресторана','GET','/menu?restaurantId=1&maxPrice=15',200),
    request('Карточка блюда','GET','/menu/1',200,checks=['pm.test("Название блюда", () => pm.expect(pm.response.json().name).to.eql("Салат с авокадо"));']),
    request('Регистрация','POST','/auth/register',201,body=CREDENTIALS,
            pre=['const runId = pm.variables.replaceIn("{{$guid}}");',
                 'pm.collectionVariables.set("email", `rh-${runId}@example.test`);',
                 'pm.collectionVariables.set("requestKey", runId);']),
    request('Вход','POST','/auth/login',200,body=CREDENTIALS,
            checks=['pm.collectionVariables.set("accessToken", pm.response.json().accessToken);']),
    request('Заполнить корзину','PUT','/cart',200,token=True,
            body={'restaurantId':1,'items':[{'menuItemId':1,'quantity':2}]},
            checks=['pm.test("Итог 29 BYN", () => pm.expect(pm.response.json().total).to.eql(29));',
                    'pm.collectionVariables.set("cartId", pm.response.json().id);']),
    request('Посмотреть корзину','GET','/cart',200,token=True),
    request('Создать заказ','POST','/orders',201,body={'cartId':'{{cartId}}'},token=True,key=True,
            checks=['pm.collectionVariables.set("orderId", pm.response.json().id);']),
    request('Повторить запрос создания','POST','/orders',201,body={'cartId':'{{cartId}}'},token=True,key=True,
            checks=['pm.test("Тот же заказ", () => pm.expect(pm.response.json().id).to.eql(Number(pm.collectionVariables.get("orderId"))));']),
    request('Учебная оплата','POST','/orders/{{orderId}}/payments',201,body={'method':'DEMO'},token=True),
    request('Посмотреть заказ','GET','/orders/{{orderId}}',200,token=True,
            checks=['pm.test("Заказ оплачен", () => pm.expect(pm.response.json().status).to.eql("PAID"));']),
    request('Отменить заказ','POST','/orders/{{orderId}}/cancel',200,body={'reason':'Учебная демонстрация'},token=True,
            checks=['pm.test("Возврат в демо-режиме", () => pm.expect(pm.response.json().refundStatus).to.eql("SUCCESS"));']),
    request('История','GET','/orders',200,token=True,
            checks=['pm.test("Отменённый заказ в истории", () => pm.expect(pm.response.json()[0].status).to.eql("CANCELLED"));']),
    request('Корзина без авторизации','GET','/cart',401),
]
collection = {
    'info':{'name':'RestaurantHub — ЛР №7','schema':'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'},
    'variable':[{'key':k,'value':v} for k,v in {
        'baseUrl':'http://127.0.0.1:8080/api/v1','email':'','password':'lab7-fixture-pass',
        'accessToken':'','cartId':'','orderId':'','requestKey':'',
    }.items()],
    'item':items
}
OUT.write_text(json.dumps(collection,ensure_ascii=False,indent=2)+'\n')
