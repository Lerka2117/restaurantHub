const AxeBuilder=require('@axe-core/playwright').default;
const {test,expect,cart}=require('../fixture');
const {Menu,Cart,Site}=require('../pages/site');

test('UI-37 меню PWA 375×812 и отсутствие горизонтальной прокрутки',async ({page})=>{
  const menu=await new Menu(page).open('',true);
  await expect(menu.nav('Меню',true)).toBeVisible();
  await expect(menu.nav('Меню')).toBeHidden();
  await expect(menu.dish('Салат с авокадо')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(375);
});
test('UI-38 мобильная корзина и открытие заказов',async ({signed,buyer,request})=>{
  await cart(request,buyer.token);
  const basket=await new Cart(signed).open('#cart',true);
  await expect(basket.main.getByText('1 шт.')).toBeVisible();
  await basket.nav('Заказы',true).click();
  await expect(basket.heading('Мои заказы')).toBeVisible();
});
test('UI-39 офлайн-оболочка после активации service worker',async ({page,context})=>{
  const site=await new Site(page).open('#agent',true);
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(site.heading('Помощник RestaurantHub')).toBeVisible();
    await expect(site.main.getByText(/Офлайн/)).toBeVisible();
  } finally {await context.setOffline(false);}
});
test('UI-40 мобильный экран входа проходит axe',async ({page},info)=>{
  const site=await new Site(page).open('#account',true);
  await expect(site.heading('Аккаунт')).toBeVisible();
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  await info.attach('axe-mobile',{body:JSON.stringify(result,null,2),contentType:'application/json'});
  expect(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))).toEqual([]);
});
