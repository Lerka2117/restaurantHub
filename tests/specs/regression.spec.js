const {test,expect,cart,order}=require('../fixture');
const {Account,Cart,Orders}=require('../pages/site');

test('UI-01 D01 гость перенаправляется из корзины на вход',async ({page})=>{
  const account=await new Account(page).open('#cart');
  await expect(page).toHaveURL(/#account$/);
  await expect(account.email).toBeVisible();
});
test('UI-02 D02 при 99 порциях кнопка увеличения недоступна',async ({signed,buyer,request})=>{
  await cart(request,buyer.token,99);
  const basket=await new Cart(signed).open('#cart');
  await expect(basket.main.getByText('99 шт.')).toBeVisible();
  await expect(basket.plus).toBeDisabled();
});
test('UI-03 D03 пробелы в причине выявляются до сетевого запроса',async ({signed,buyer,request})=>{
  const {id}=await order(request,buyer.token);
  const orders=await new Orders(signed).open('#orders');
  await orders.button(id,'Отменить заказ').click();
  await orders.reason(id).fill('   ');
  await orders.button(id,'Подтвердить отмену').click();
  await expect(orders.article(id).getByRole('alert')).toHaveText('Укажите причину отмены.');
  await expect(orders.article(id)).toContainText('Ожидает оплаты');
});
