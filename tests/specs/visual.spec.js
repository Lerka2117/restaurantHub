const {test,expect}=require('../fixture');
const {Menu,Account}=require('../pages/site');
test('UI-41 визуальный эталон каталога',async ({page},info)=>{
  const menu=await new Menu(page).open();
  await expect(menu.cards).toHaveCount(3);
  await page.evaluate(()=>document.fonts.ready);
  await menu.main.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
  const options={animations:'disabled',maxDiffPixelRatio:0.005};
  await expect(page).toHaveScreenshot('catalog.png',options);
  await info.attach('catalog',{body:await page.screenshot(),contentType:'image/png'});
});
test('UI-42 визуальный эталон мобильной формы входа',async ({page},info)=>{
  await page.setViewportSize({width:375,height:812});
  const account=await new Account(page).open('#account',true);
  await expect(account.email).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  await expect(page).toHaveScreenshot('mobile-login.png',{animations:'disabled',maxDiffPixelRatio:0.005});
  await info.attach('mobile-login',{body:await page.screenshot(),contentType:'image/png'});
});
