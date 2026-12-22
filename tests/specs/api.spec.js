const Ajv=require('ajv');
const {randomUUID}=require('node:crypto');
const {test,expect,auth,prefix,cart,credentials}=require('../fixture');
const {removeAccount,localData}=require('../database');
const menu=prefix+'/menu';
test('API-01 HTTP 200 и JSON-схема массива меню',async ({request})=>{
  const res=await request.get(menu,{params:{restaurantId:1}});
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('application/json');
  const validate=new Ajv().compile({type:'array',minItems:1,items:{type:'object',
    required:['id','restaurantId','categoryId','category','name','ingredients','price','available'],
    additionalProperties:false,properties:{id:{type:'integer'},restaurantId:{type:'integer'},
      categoryId:{type:'integer'},category:{type:'string'},name:{type:'string'},
      ingredients:{type:'string'},price:{type:'number',exclusiveMinimum:0},available:{type:'boolean'}}}});
  expect(validate(await res.json()),JSON.stringify(validate.errors)).toBeTruthy();
});
test('API-02 HTTP 201 регистрация',async ({request})=>{
  const user=credentials();
  try {
    const res=await request.post(prefix+'/auth/register',{data:user});
    expect(res.status()).toBe(201);
    expect(await res.json()).toMatchObject({email:user.email,role:'CUSTOMER'});
  } finally {await removeAccount(user.email);}
});
for (const [id,label,params,status] of [
  ['03','отсутствует ID',{},400],
  ['04','нет ресторана',{restaurantId:9007199254740991},404],
  ['05','необрабатываемая страница 0',{restaurantId:1,page:0},422],
  ['06','размер 101',{restaurantId:1,size:101},422],
  ['07','неизвестная сортировка',{restaurantId:1,sort:'unknown'},400],
  ['08','поиск длиннее 150',{restaurantId:1,q:'x'.repeat(151)},400],
]) {
  test(`API-${id} ${label}`,async ({request})=>{
    const res=await request.get(menu,{params});
    expect(res.status()).toBe(status);
    expect(await res.json()).toMatchObject({code:String(status),message:expect.any(String)});
  });
}
test('API-09 пагинация и порядок не дублируют элементы',async ({request})=>{
  const params={restaurantId:1,size:2,sort:'price-asc'};
  const pages=await Promise.all([1,2,3].map(async page=>{
    const res=await request.get(menu,{params:{...params,page}});
    expect(res.status()).toBe(200);
    return res.json();
  }));
  expect(pages.map(rows=>rows.length)).toEqual([2,2,0]);
  const all=pages.flat();
  expect(new Set(all.map(x=>x.id)).size).toBe(4);
  expect(all.map(x=>x.price)).toEqual([8,12,14.5,22]);
});
test('API-10 совместные фильтры поиска, категории и цены',async ({request})=>{
  const res=await request.get(menu,{params:{restaurantId:1,q:'АВОКАДО',categoryId:1,maxPrice:14.5}});
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject([{id:1,price:14.5}]);
});
test('API-11 без Bearer аккаунт возвращает 401',async ({request})=>{
  expect((await request.get(prefix+'/auth/me')).status()).toBe(401);
});
test('API-12 действительный Bearer возвращает владельца',async ({request,buyer})=>{
  const res=await request.get(prefix+'/auth/me',{headers:auth(buyer.token)});
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({email:buyer.email});
});
test('API-13 покупатель не имеет полномочий администратора',async ({request,buyer})=>{
  expect((await request.get(prefix+'/admin/menu',{headers:auth(buyer.token)})).status()).toBe(403);
});
test('API-14 повтор DELETE возвращает 204, публичный ресурс отсутствует',async ({request,administrator})=>{
  const headers=auth(administrator.token);
  const name='Удаление '+administrator.email;
  try {
    const created=await request.post(prefix+'/admin/menu',{headers,data:{name,categoryId:1,restaurantId:2,ingredients:'Учебный состав',price:1}});
    expect(created.status()).toBe(201);
    const {id}=await created.json();
    for(let i=0;i<2;i++) expect((await request.delete(prefix+'/admin/menu/'+id,{headers})).status()).toBe(204);
    expect((await request.get(menu+'/'+id)).status()).toBe(404);
  } finally {
    await localData(async db=>{
      await db.query('DELETE FROM menu_item WHERE dish_id IN (SELECT id FROM dish WHERE name=$1)',[name]);
      await db.query('DELETE FROM dish WHERE name=$1',[name]);
    });
  }
});
test('API-15 идемпотентность создания заказа по ключу',async ({request,buyer})=>{
  const basket=await cart(request,buyer.token);
  const headers={...auth(buyer.token),'Idempotency-Key':randomUUID()};
  const data={cartId:basket.id};
  const first=await request.post(prefix+'/orders',{headers,data});
  const second=await request.post(prefix+'/orders',{headers,data});
  expect([first.status(),second.status()]).toEqual([201,201]);
  expect(await first.json()).toEqual(await second.json());
});
