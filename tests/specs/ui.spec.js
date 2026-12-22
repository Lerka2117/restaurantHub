const AxeBuilder=require('@axe-core/playwright').default;
const {test,expect,credentials,auth,prefix,cart,order}=require('../fixture');
const {removeAccount,localData}=require('../database');
const {Site,Menu,Cart,Account,Orders,Operations}=require('../pages/site');
const salad='Салат с авокадо';
const accountRoute='#account';

test('UI-04 существующий клиент входит',async ({page,buyer})=>{
  const account=await new Account(page).open(accountRoute);
  await test.step('Ввести данные и отправить форму',async()=>{await account.fill(buyer);await account.submit.click();});
  await expect(account.main.getByText(buyer.email)).toBeVisible();
});
test('UI-05 неверный пароль',async ({page,buyer})=>{
  const account=await new Account(page).open(accountRoute);
  await account.fill({...buyer,password:'AnotherPassword'});
  await account.submit.click();
  await expect(account.error).toHaveText('Неверная почта или пароль');
});
test('UI-06 неизвестный адрес',async ({page})=>{
  const account=await new Account(page).open(accountRoute);
  await account.fill(credentials());
  await account.submit.click();
  await expect(account.error).toHaveText('Неверная почта или пароль');
});
test('UI-07 выход отзывает сессию',async ({signed,buyer,request})=>{
  const account=await new Account(signed).open(accountRoute);
  await account.logout.click();
  await expect(account.email).toBeVisible();
  expect((await request.get(prefix+'/auth/me',{headers:auth(buyer.token)})).status()).toBe(401);
});
test('UI-08 регистрация и автоматический вход',async ({page,request})=>{
  const user=credentials();
  const account=await new Account(page).open(accountRoute);
  try {
    await account.register();
    await account.fill(user);
    await account.submit.click();
    await expect(account.main.getByText(user.email)).toBeVisible();
    const token=await page.evaluate(()=>sessionStorage.getItem('rh8-session'));
    expect((await (await request.get(prefix+'/auth/me',{headers:auth(token)})).json()).role).toBe('CUSTOMER');
  } finally {await removeAccount(user.email);}
});
for (const [id,label,fields,error] of [
  ['09','пустая почта',{email:'',password:'ExamplePass'},'valueMissing'],
  ['10','некорректная почта',{email:'invalid-address',password:'ExamplePass'},'typeMismatch'],
  ['11','пароль в 7 символов',{email:'qa-form@example.test',password:'1234567'},'tooShort'],
  ['12','пустой пароль',{email:'qa-form@example.test',password:''},'valueMissing'],
]) {
  test(`UI-${id} ${label}`,async ({page})=>{
    const account=await new Account(page).open(accountRoute);
    await account.register();
    await account.fill(fields);
    const input= id==='09'||id==='10' ? account.email : account.password;
    await expect.poll(()=>input.evaluate((el,key)=>el.validity[key],error)).toBe(true);
    await account.submit.click();
    await expect(account.submit).toBeVisible();
  });
}
test('UI-13 граница в восемь символов',async ({page})=>{
  const user=credentials('12345678');
  const account=await new Account(page).open(accountRoute);
  try {
    await account.register();
    await account.fill(user);
    await account.submit.click();
    await expect(account.main.getByText(user.email)).toBeVisible();
  } finally {await removeAccount(user.email);}
});
test('UI-14 повторная регистрация',async ({page,buyer})=>{
  const account=await new Account(page).open(accountRoute);
  await account.register();
  await account.fill(buyer);
  await account.submit.click();
  await expect(account.error).toHaveText('Аккаунт с таким адресом уже существует');
});
test('UI-15 поиск без учёта регистра',async ({page})=>{
  const menu=await new Menu(page).open();
  await menu.search.fill('АВОКАДО');
  await expect(menu.dish(salad)).toBeVisible();
  await expect(menu.cards).toHaveCount(1);
});
test('UI-16 пустая выдача',async ({page})=>{
  const menu=await new Menu(page).open();
  await menu.search.fill('неттакогоблюда');
  await expect(menu.main.getByRole('status')).toHaveText('Блюда по этому запросу не найдены.');
});
test('UI-17 фильтр ресторана',async ({page})=>{
  const menu=await new Menu(page).open();
  await menu.restaurant.selectOption({label:'Терраса'});
  await expect(menu.dish('Паста с томатами')).toBeVisible();
  await expect(menu.dish(salad)).toHaveCount(0);
});
test('UI-18 сортировка от дешёвых',async ({page})=>{
  const menu=await new Menu(page).open();
  await menu.sort.selectOption('price-asc');
  await expect(menu.cards.first()).toContainText('Панна-котта');
});
test('UI-19 сортировка от дорогих',async ({page})=>{
  const menu=await new Menu(page).open();
  await menu.sort.selectOption('price-desc');
  await expect(menu.cards.first()).toContainText('Бургер RestaurantHub');
});
test('UI-20 пагинация и возврат',async ({page})=>{
  const menu=await new Menu(page).open();
  await expect(menu.previous).toBeDisabled();
  await menu.next.click();
  await expect(menu.main.getByText('Страница 2 из 2')).toBeVisible();
  await expect(menu.next).toBeDisabled();
  await menu.previous.click();
  await expect(menu.dish(salad)).toBeVisible();
});
test('UI-21 индикатор загрузки',async ({page})=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/api/v1/menu?*',async route=>{await gate;await route.continue();});
  const menu=await new Menu(page).open();
  try {await expect(menu.main.getByText('Загружаем меню…')).toBeVisible();}
  finally {release();}
  await expect(menu.dish(salad)).toBeVisible();
});
test('UI-22 ошибка каталога и повтор',async ({page})=>{
  await page.route('**/api/v1/menu?*',route=>route.fulfill({status:503,body:'{}'}),{times:1});
  const menu=await new Menu(page).open();
  await expect(menu.error).toContainText('Каталог недоступен');
  await menu.error.getByRole('button',{name:'Повторить'}).click();
  await expect(menu.dish(salad)).toBeVisible();
});
test('UI-23 гостю предлагают вход при добавлении',async ({page})=>{
  const menu=await new Menu(page).open();
  await menu.add(salad).click();
  await expect(page).toHaveURL(/#account$/);
});
test('UI-24 покупателю недоступно управление',async ({signed})=>{
  const site=await new Site(signed).open('#work');
  await expect(site.nav('Управление')).toHaveCount(0);
  await expect(site.heading('Управление сетью')).toHaveCount(0);
});
test('UI-25 покупатель добавляет блюдо, данные сохранены в API',async ({signed,buyer,request})=>{
  const menu=await new Menu(signed).open();
  await expect.poll(()=>signed.evaluate(()=>Boolean(sessionStorage.getItem('rh8-session')))).toBe(true);
  await menu.nav('Аккаунт').click();
  await expect(menu.main.getByText(buyer.email)).toBeVisible();
  await menu.nav('Меню').click();
  await menu.add(salad).click();
  await expect(menu.main.getByText(salad+' добавлено в корзину.')).toBeVisible();
  const r=await request.get(prefix+'/cart',{headers:auth(buyer.token)});
  expect((await r.json()).items).toEqual([{menuItemId:1,quantity:1}]);
});
test('UI-26 увеличение количества пересчитывает сумму',async ({signed,buyer,request})=>{
  await cart(request,buyer.token);
  const basket=await new Cart(signed).open('#cart');
  await basket.plus.click();
  await expect(basket.main.getByText(/Итого 29,00/)).toBeVisible();
});
test('UI-27 последняя порция удаляется',async ({signed,buyer,request})=>{
  await cart(request,buyer.token);
  const basket=await new Cart(signed).open('#cart');
  await basket.minus.click();
  await expect(basket.main.getByText('В корзине пока нет блюд.')).toBeVisible();
});
test('UI-28 очистка корзины',async ({signed,buyer,request})=>{
  await cart(request,buyer.token,2);
  const basket=await new Cart(signed).open('#cart');
  await basket.clear.click();
  await expect(basket.main.getByText('В корзине пока нет блюд.')).toBeVisible();
});
test('UI-29 заказ требует подтверждения состава',async ({signed,buyer,request})=>{
  await cart(request,buyer.token);
  const basket=await new Cart(signed).open('#cart');
  await expect(basket.checkout).toBeDisabled();
  await basket.confirm.check();
  await expect(basket.checkout).toBeEnabled();
});
test('UI-30 оформление заказа',async ({signed,buyer,request})=>{
  await cart(request,buyer.token);
  const basket=await new Cart(signed).open('#cart');
  await basket.confirm.check();
  await basket.checkout.click();
  await expect(basket.main.getByText('Ожидает оплаты',{exact:true})).toBeVisible();
  expect(await (await request.get(prefix+'/orders',{headers:auth(buyer.token)})).json()).toHaveLength(1);
});
test('UI-31 учебная оплата',async ({signed,buyer,request})=>{
  const {id}=await order(request,buyer.token);
  const orders=await new Orders(signed).open('#orders');
  await orders.button(id,'Оплатить (демо)').click();
  await expect(orders.article(id)).toContainText('Оплачен (демо)');
});
test('UI-32 отмена с причиной',async ({signed,buyer,request})=>{
  const {id}=await order(request,buyer.token);
  const orders=await new Orders(signed).open('#orders');
  await orders.button(id,'Отменить заказ').click();
  await orders.reason(id).fill('Изменились планы');
  await orders.button(id,'Подтвердить отмену').click();
  await expect(orders.article(id)).toContainText('Отменён');
});
test('UI-33 проверка статуса',async ({signed,buyer,request})=>{
  const {id}=await order(request,buyer.token);
  const orders=await new Orders(signed).open('#orders');
  await orders.button(id,'Проверить статус').click();
  await expect(orders.article(id).getByRole('status')).toHaveText('Актуальный статус: Ожидает оплаты');
});
test('UI-34 CRUD позиции через панель администратора',async ({page,administrator,request})=>{
  const name='ЛР9 '+administrator.email;
  const headers=auth(administrator.token);
  await page.addInitScript(token=>sessionStorage.setItem('rh8-session',token),administrator.token);
  const ops=await new Operations(page).open('#work');
  try {
    await ops.create(name);
    const item=ops.item(name);
    await expect(item).toContainText('6,25');
    const created=(await (await request.get(prefix+'/admin/menu',{headers})).json()).find(x=>x.name===name);
    const form=ops.form('Изменить цену и открыть продажу');
    await form.getByLabel('ID позиции').fill(String(created.id));
    await form.getByLabel('Цена, BYN').fill('7.50');
    await form.getByRole('button',{name:'Сохранить'}).click();
    await expect(item).toContainText('7,50');
    await item.getByRole('button',{name:'Удалить позицию'}).click();
    await item.getByRole('button',{name:'Подтвердить удаление'}).click();
    await expect(item).toHaveCount(0);
    expect((await request.get(prefix+'/menu/'+created.id)).status()).toBe(404);
  } finally {
    await localData(async db=>{
      await db.query('DELETE FROM menu_item WHERE dish_id IN (SELECT id FROM dish WHERE name=$1)',[name]);
      await db.query('DELETE FROM dish WHERE name=$1',[name]);
    });
  }
});
test('UI-35 настольная навигация и переход с клавиатуры',async ({page})=>{
  const site=await new Site(page).open();
  await expect(site.nav('Меню')).toBeVisible();
  await expect(site.nav('Меню',true)).toBeHidden();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link',{name:'К содержимому'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(site.main).toBeFocused();
});
test('UI-36 доступность каталога по axe WCAG AA',async ({page},info)=>{
  const menu=await new Menu(page).open();
  await expect(menu.dish(salad)).toBeVisible();
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  await info.attach('axe-web',{body:JSON.stringify(result,null,2),contentType:'application/json'});
  expect(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);
});

for(const [id,validEmail,longPassword,register] of [
  ['43',true,true,true],['44',true,false,false],
  ['45',false,true,false],['46',false,false,true],
]) {
  test(`UI-${id} попарная проверка формы`,async ({page})=>{
    const account=await new Account(page).open(accountRoute);
    const user=credentials(longPassword?'Abcde123':'Abcde12');
    try {
      if(register) await account.register();
      await account.fill({...user,email:validEmail?user.email:'bad-address'});
      await account.submit.click();
      if(validEmail&&longPassword) await expect(account.main.getByText(user.email)).toBeVisible();
      else {
        expect(await account.email.evaluate(el=>el.validity.valid)).toBe(validEmail);
        expect(await account.password.evaluate(el=>el.validity.valid)).toBe(longPassword);
        await expect(account.submit).toBeVisible();
      }
    } finally {await removeAccount(user.email);}
  });
}
