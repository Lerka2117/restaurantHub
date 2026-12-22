class Site {
  constructor(page) {
    this.page=page;
    this.main=page.getByRole('main');
    this.error=page.getByRole('alert');
  }
  async open(hash='',mobile=false) {
    await this.page.goto((mobile?'/mobile.html':'/')+hash);
    return this;
  }
  nav(label,mobile=false) {
    return this.page.getByRole('navigation',{name:mobile?'Мобильная навигация':'Основная навигация'}).getByRole('link',{name:label});
  }
  heading(name) {return this.main.getByRole('heading',{name,exact:true});}
}
class Account extends Site {
  constructor(page) {
    super(page);
    this.email=this.main.getByLabel('Электронная почта');
    this.password=this.main.getByLabel('Пароль');
    this.submit=this.main.getByRole('button',{name:/^(Войти|Зарегистрироваться)$/});
    this.logout=this.main.getByRole('button',{name:'Выйти',exact:true});
  }
  async fill({email,password}) {await this.email.fill(email); await this.password.fill(password); return this;}
  async register() {await this.main.getByRole('button',{name:'Создать аккаунт'}).click(); return this;}
}
class Menu extends Site {
  constructor(page) {
    super(page);
    this.search=this.main.getByLabel('Название блюда');
    this.restaurant=this.main.getByLabel('Ресторан',{exact:true});
    this.cards=this.main.getByRole('article');
    this.sort=this.main.getByLabel('Сортировка');
    this.next=this.main.getByRole('button',{name:'Следующая страница'});
    this.previous=this.main.getByRole('button',{name:'Предыдущая страница'});
  }
  dish(name) {return this.cards.filter({has:this.page.getByRole('heading',{name,exact:true})});}
  add(name) {return this.main.getByRole('button',{name:'В корзину: '+name,exact:true});}
}
class Cart extends Site {
  constructor(page) {
    super(page);
    this.plus=this.main.getByRole('button',{name:'Добавить одну порцию'});
    this.minus=this.main.getByRole('button',{name:'Убрать одну порцию'});
    this.clear=this.main.getByRole('button',{name:'Очистить корзину'});
    this.checkout=this.main.getByRole('button',{name:'Оформить заказ'});
    this.confirm=this.main.getByRole('checkbox');
  }
}
class Orders extends Site {
  article(id) {return this.main.getByRole('article').filter({has:this.page.getByRole('heading',{name:'Заказ №'+id,exact:true})});}
  button(id,name) {return this.article(id).getByRole('button',{name,exact:true});}
  reason(id) {return this.article(id).getByLabel('Причина отмены заказа №'+id);}
}
class Operations extends Site {
  form(title) {return this.main.getByRole('form',{name:title});}
  async create(name) {
    const form=this.form('Новое блюдо');
    for (const [label,value] of [['Название',name],['ID категории','1'],['ID ресторана','2'],['Состав','Учебный состав'],['Цена, BYN','6.25']])
      await form.getByLabel(label,{exact:true}).fill(value);
    await form.getByRole('button',{name:'Сохранить'}).click();
    return this;
  }
  item(name) {return this.main.getByRole('article').filter({has:this.page.getByRole('heading',{name,exact:true})});}
}
module.exports={Site,Account,Menu,Cart,Orders,Operations};
