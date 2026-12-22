const {test: base, expect} = require('@playwright/test');
const {randomUUID} = require('node:crypto');
const {pool,removeAccount}=require('./database');
const prefix = '/api/v1';
const credentials = (password = process.env.QA_PASSWORD || 'Library9Example') =>
  ({email:`qa-${randomUUID()}@example.test`, password});
const auth = token => ({Authorization:'Bearer '+token});
async function customer(request) {
  const account = credentials();
  const created = await request.post(prefix+'/auth/register',{data:account});
  expect(created.status()).toBe(201);
  const logged = await request.post(prefix+'/auth/login',{data:account});
  expect(logged.status()).toBe(200);
  return {...account, token:(await logged.json()).accessToken};
}
async function cart(request, token, quantity=1) {
  const r = await request.put(prefix+'/cart',{headers:auth(token),data:{restaurantId:1,items:[{menuItemId:1,quantity}]}});
  expect(r.ok()).toBeTruthy();
  return r.json();
}
async function order(request, token) {
  const basket=await cart(request,token);
  const r=await request.post(prefix+'/orders',{headers:{...auth(token),'Idempotency-Key':randomUUID()},data:{cartId:basket.id}});
  expect(r.status()).toBe(201);
  return r.json();
}
const test=base.extend({
  buyer: async ({request},use) => {
    const account=await customer(request);
    try { await use(account); }
    finally { await removeAccount(account.email); }
  },
  administrator: async ({request},use) => {
    const account=await customer(request);
    try {
      await pool.query("UPDATE customer SET role='ADMIN' WHERE email=$1",[account.email]);
      await use(account);
    } finally { await removeAccount(account.email); }
  },
  signed: async ({page,buyer},use) => {
    await page.addInitScript(token => {
      if (!sessionStorage.getItem('rh9-fixture-loaded')) {
        sessionStorage.setItem('rh8-session',token);
        sessionStorage.setItem('rh9-fixture-loaded','1');
      }
    },buyer.token);
    await use(page);
  },
});
module.exports={test,expect,credentials,auth,prefix,cart,order,customer};
