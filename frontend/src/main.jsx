import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { request, menuUrl, priceLabel, changeQuantity, orderLabels } from './api.js';
import { Operations } from './operations.jsx';
import './style.css';
import styles from './style.module.css';

const layout = document.documentElement.dataset.view;
const root = document.getElementById('root');
const url = '/api/v1';
const pages = { menu: 'Меню', cart: 'Корзина', orders: 'Заказы', account: 'Аккаунт', agent: 'Помощник', work: 'Управление' };
const icons = { menu:'menu', cart:'bag', orders:'clock', account:'user', agent:'spark', work:'menu' };
const emoji = ['🥗','🍝','🍔','🍰','🥣','🥙','🍮','🍕'];
const iconsPath = '/icons.svg';

function Icon({ name }) {
  return <svg className={styles.icon} aria-hidden="true" focusable="false"><use href={iconsPath+'#'+name} /></svg>;
}

function go(page) {
  window.location.hash = page;
}

function readPage() {
  const route=window.location.hash.slice(1);
  return Object.hasOwn(pages,route) ? route : 'menu';
}

function useData(path, revision) {
  const [data,setData] = useState({key:'',value:null,error:null});
  const key = path ? path + '|' + revision : '';
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(path,{signal:controller.signal}).then(value => {
      if (!controller.signal.aborted) setData({key,value,error:null});
    }).catch(error => {
      if (!controller.signal.aborted) setData({key,value:null,error});
    });
    return () => controller.abort();
  },[path,key]);
  return data.key === key ? data : {value:null,error:null};
}

function Dish({ item, add, busy }) {
  return <article className="card">
    {item.id===1 ? <img className="card__photo" src="/img/salad-480.webp" alt="Порция салата с авокадо" width="480"
      height="320" loading="lazy" decoding="async" /> : <div className="card__art" aria-hidden="true">{emoji[item.id-1] ?? '🍽️'}</div>}
    <div className="card__body">
      <p className="muted small">{item.category}</p>
      <h3>{item.name}</h3>
      <details><summary>Состав блюда</summary><p>{item.ingredients}</p></details>
      <p className="card__price">{priceLabel(item.price)}</p>
      <button className="button" disabled={!item.available || busy}
        aria-label={item.available ? 'В корзину: '+item.name : undefined}
        onClick={() => add(item)}>{item.available ? 'В корзину' : 'Нет в наличии'}</button>
    </div>
  </article>;
}

function Account({ profile, login, logout, busy }) {
  const [register,setRegister] = useState(false);
  return <section className="screen"><h2>Аккаунт</h2>
    {profile ? <div className="panel"><p>{profile.email}</p><p className="muted">Роль: {profile.role}</p>
      <button className="button button--secondary" disabled={busy} onClick={logout}>Выйти</button></div>
      : <form className="panel form" onSubmit={event=>{
        event.preventDefault();
        login(Object.fromEntries(new FormData(event.currentTarget)),register);
      }}>
        <h3>{register ? 'Создать аккаунт' : 'Войти в RestaurantHub'}</h3>
        <label>Электронная почта <input required name="email" type="email" autoComplete="email" maxLength={254} /></label>
        <label>Пароль <input required name="password" type="password" minLength={8} maxLength={72}
          autoComplete={register ? 'new-password' : 'current-password'} /></label>
        <button className="button" disabled={busy}>{register ? 'Зарегистрироваться' : 'Войти'}</button>
        <button type="button" className="button button--secondary" onClick={()=>setRegister(!register)}>
          {register ? 'У меня есть аккаунт' : 'Создать аккаунт'}</button>
      </form>}
  </section>;
}

function Cart({ cart, names, restaurants, change, clear, checkout, busy }) {
  const [accepted,setAccepted]=useState(false);
  return <section className="screen"><h2>Корзина</h2>
    {!cart ? <p role="status">Загружаем корзину…</p> : cart.items.length===0 ? <div className="panel">
      <p>В корзине пока нет блюд.</p><a className="button" href="#menu">Открыть меню</a></div>
      : <div className="panel stack">
        <p>Самовывоз: <strong>{restaurants.find(r=>r.id===cart.restaurantId)?.name ?? 'ресторан №'+cart.restaurantId}</strong></p>
        {cart.items.map(item => <div className="item-row" key={item.menuItemId}>
          <div><strong>{names.get(item.menuItemId) ?? 'Блюдо №'+item.menuItemId}</strong>
            <p className="muted">{item.quantity} шт.</p></div>
          <div className="actions">
            <button type="button" className="button button--secondary" aria-label="Убрать одну порцию" disabled={busy}
              onClick={()=>change(item.menuItemId,-1)}>−</button>
            <button type="button" className="button button--secondary" aria-label="Добавить одну порцию" disabled={busy || item.quantity>=99}
              onClick={()=>change(item.menuItemId,1)}>+</button>
          </div>
        </div>)}
        <p className="total">Итого {priceLabel(cart.total)}</p>
        <label className="checkbox"><input type="checkbox" checked={accepted} onChange={event=>setAccepted(event.target.checked)} />
          Подтверждаю состав заказа и ресторан самовывоза</label>
        <div className="actions"><button className="button" disabled={!accepted || busy} onClick={checkout}>Оформить заказ</button>
          <button className="button button--secondary" disabled={busy} onClick={clear}>Очистить корзину</button></div>
      </div>}
  </section>;
}

function Orders({ orders, restaurants, open, current, pay, cancel, busy }) {
  const [confirmation,setConfirmation]=useState(null);
  const [reasonError,setReasonError]=useState(false);
  const active = current ? orders.find(o=>o.id===current) : null;
  return <section className="screen"><h2>Мои заказы</h2>
    {!orders.length && <p>Заказов пока нет.</p>}
    <div className="stack">{orders.map(order=><article className="panel" key={order.id}>
      <div className="item-row"><h3>Заказ №{order.id}</h3><strong>{priceLabel(order.total)}</strong></div>
      <p>Самовывоз: {restaurants.find(r=>r.id===order.restaurantId)?.name ?? 'ресторан №'+order.restaurantId}</p>
      <p className="order-status">{orderLabels[order.status] ?? order.status}</p>
      <div className="actions">
        <button className="button button--secondary" onClick={()=>open(order.id)} disabled={busy}>Проверить статус</button>
        {order.status==='PENDING_PAYMENT' && <button className="button" disabled={busy} onClick={()=>pay(order.id)}>Оплатить (демо)</button>}
        {['PENDING_PAYMENT','PAID'].includes(order.status) && <button className="button button--secondary" disabled={busy}
          onClick={()=>{setReasonError(false);setConfirmation(order.id);}}>Отменить заказ</button>}
      </div>
      {active?.id===order.id && <p role="status">Актуальный статус: {orderLabels[active.status]}</p>}
      {confirmation===order.id && <form className="form" onSubmit={event=>{
        event.preventDefault();
        const reason = new FormData(event.currentTarget).get('reason').trim();
        if (!reason) {setReasonError(true);return;}
        setReasonError(false);
        cancel(order.id,reason,()=>setConfirmation(null));
      }}>
        <label>Причина отмены заказа №{order.id}<input name="reason" required maxLength={250} /></label>
        {reasonError && <p role="alert">Укажите причину отмены.</p>}
        <div className="actions"><button className="button" disabled={busy}>Подтвердить отмену</button>
          <button type="button" className="button button--secondary" onClick={()=>setConfirmation(null)}>Оставить заказ</button></div>
      </form>}
    </article>)}</div>
  </section>;
}

function Agent() {
  return <section className="screen"><h2>Помощник RestaurantHub</h2>
    <article className="panel"><h3>Поиск через MCP</h3>
      <ol><li>В локальном проекте настройте Python MCP по инструкции подключения.</li>
        <li>Запустите Inspector или добавьте сервер в клиент с поддержкой MCP по stdio.</li>
        <li>Для меню используйте <code>find_dishes</code>. Для своего заказа создайте отдельную сессию клиента и передайте её через локальную переменную.</li></ol>
      <p>Агент может посмотреть меню и статус. Отмена неоплаченного заказа требует подтверждения. Учебная оплата и возврат доступны в интерфейсе заказов.</p>
      <a className="button button--secondary" href="/mcp-guide.html">Инструкция подключения MCP</a>
    </article>
    {layout==='mobile' && <article className="panel"><h3>Добавить на домашний экран</h3>
      <p>В мобильном браузере откройте меню и выберите «Установить приложение» или «На экран Домой». Без интернета доступна оболочка приложения. Операции с заказами требуют соединения.</p>
    </article>}
  </section>;
}

function App() {
  const [page,setPage]=useState(readPage);
  const [token,setToken]=useState(()=>sessionStorage.getItem('rh8-session') ?? '');
  const [profile,setProfile]=useState(null);
  const [checking,setChecking]=useState(Boolean(token));
  const [cart,setCart]=useState(null);
  const [orders,setOrders]=useState([]);
  const [current,setCurrent]=useState(null);
  const [choice,setChoice]=useState(0);
  const [search,setSearch]=useState('');
  const [sort,setSort]=useState('default');
  const [menuPage,setMenuPage]=useState(1);
  const [revision,setRevision]=useState(0);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [offline,setOffline]=useState(!navigator.onLine);
  const orderKey=useRef('');
  const busyRef=useRef(false);
  const mainRef=useRef(null);
  const restaurantState=useData(url+'/restaurants',revision);
  const restaurants=restaurantState.value ?? [];
  const selected=restaurants.find(item=>item.id===choice) ?? restaurants[0];
  const menu=useData(selected ? menuUrl(selected.id,search) : null,revision);
  const cartMenu=useData(cart?.items.length ? menuUrl(cart.restaurantId) : null,revision);
  const names=new Map((cartMenu.value ?? []).map(item=>[item.id,item.name]));
  const orderedMenu = sort==='default' ? menu.value : menu.value?.toSorted((a,b)=>(
    sort==='price-asc' ? a.price-b.price : b.price-a.price) || a.id-b.id);
  const pageSize=3;
  const lastMenuPage=Math.max(1,Math.ceil((orderedMenu?.length ?? 0)/pageSize));
  const visiblePage=Math.min(menuPage,lastMenuPage);
  const customer=profile?.role==='CUSTOMER';
  const staff=Boolean(profile && !customer);

  useEffect(()=>{
    if (!checking && !profile && ['cart','orders','work'].includes(page)) go('account');
  },[checking,profile,page]);

  const clearSession=useCallback(()=>{
    sessionStorage.removeItem('rh8-session');
    setToken(''); setProfile(null); setCart(null); setOrders([]); setCurrent(null); setChecking(false);
    orderKey.current='';
  },[]);
  const send=useCallback((path,options={})=>request(url+path,{...options,token}),[token]);
  useEffect(()=>{
    const route=()=>{setPage(readPage()); setError(''); setNotice(''); mainRef.current?.focus();};
    const network=()=>setOffline(!navigator.onLine);
    window.addEventListener('hashchange',route);
    window.addEventListener('online',network);
    window.addEventListener('offline',network);
    return ()=>{
      window.removeEventListener('hashchange',route); window.removeEventListener('online',network); window.removeEventListener('offline',network);
    };
  },[]);
  useEffect(()=>{
    if (!token) return;
    const controller=new AbortController();
    const signal=controller.signal;
    (async()=>{
      try {
        const account=await send('/auth/me',{signal});
        if(signal.aborted)return;
        setProfile(account);
        if(account.role==='CUSTOMER'){
          const [cartData,orderData]=await Promise.all([send('/cart',{signal}),send('/orders',{signal})]);
          if(!signal.aborted){setCart(cartData);setOrders(orderData);}
        }
      } catch(err) {
        if(signal.aborted)return;
        if(err.status===401)clearSession();
        else setError('Данные аккаунта временно недоступны. Обновите страницу для повторной попытки.');
      } finally {if(!signal.aborted)setChecking(false);}
    })();
    return ()=>controller.abort();
  },[token,send,clearSession]);

  async function act(action) {
    if(busyRef.current)return;
    if(!navigator.onLine){setError('Нет соединения. Повторите действие после подключения.');return;}
    busyRef.current=true;
    setBusy(true);setError('');setNotice('');
    try {await action();}
    catch(err){if(err.status===401 && token)clearSession();setError(err.message);}
    finally{busyRef.current=false;setBusy(false);}
  }
  function login(body,register){
    act(async()=>{
      if(register)await request(url+'/auth/register',{method:'POST',body});
      const {accessToken}=await request(url+'/auth/login',{method:'POST',body});
      sessionStorage.setItem('rh8-session',accessToken);
      setChecking(true);setToken(accessToken);
    });
  }
  async function setItems(restaurantId,items){
    const changed=await send('/cart',{method:'PUT',body:{restaurantId,items}});
    orderKey.current='';setCart(changed);
  }
  function add(item){
    if(!profile){go('account');return;}
    if(!customer){setError('Корзина доступна в режиме покупателя.');return;}
    act(async()=>{
      const snapshot=cart ?? await send('/cart');
      if(snapshot.items.length && snapshot.restaurantId!==item.restaurantId){
        throw new Error('В корзине блюда другого ресторана. Оформите заказ или очистите корзину.');
      }
      await setItems(item.restaurantId,changeQuantity(snapshot.items,item.id,1));
      setNotice(item.name+' добавлено в корзину.');
    });
  }
  function checkout(){
    act(async()=>{
      if(!orderKey.current)orderKey.current=crypto.randomUUID();
      const order=await send('/orders',{method:'POST',body:{cartId:cart.id},key:orderKey.current});
      orderKey.current='';
      setCart(await send('/cart'));setOrders(await send('/orders'));setCurrent(order.id);go('orders');
    });
  }

  return <>
    <a className="skip" href="#content" onClick={event=>{event.preventDefault();mainRef.current?.focus();}}>К содержимому</a>
    <header className={styles.header}><div className="wrap header-inner">
      <a className="brand" href="#menu">Restaurant<span>Hub</span></a>
      <nav className={styles.desktopNav} aria-label="Основная навигация">
        {Object.keys(pages).filter(k=>k!=='work'||staff).map(key=><a key={key} href={'#'+key}
          aria-current={page===key?'page':undefined}>{pages[key]}{key==='cart'&&cart?.items.length>0?' · '+cart.items.length:''}</a>)}
      </nav>
      <a className="version" href={layout==='mobile'?'/':'/mobile.html'}>{layout==='mobile'?'Веб':'PWA'}</a>
    </div></header>
    <main id="content" className="wrap" tabIndex={-1} ref={mainRef}>
      <h1 className={page==='menu'?'visually-hidden':'screen-title'}>RestaurantHub</h1>
      {offline && <p className="feedback" role="status">Офлайн. Для меню и заказов подключитесь к интернету.</p>}
      {error && <p className="feedback feedback--error" role="alert">{error}</p>}
      {notice && <p className="feedback" role="status">{notice}</p>}
      {page==='menu' && <>
        <section className="hero">
          <div className="hero__copy"><p className="eyebrow">Минск · Самовывоз</p>
            <h2>Вкусные планы<br />на сегодня</h2>
            <p>Выберите ресторан, соберите заказ и заберите его в удобное время.</p>
            <a className="button" href="#catalog" onClick={event=>{
              event.preventDefault();document.getElementById('catalog').focus();document.getElementById('catalog').scrollIntoView();
            }}>Открыть каталог</a>
          </div>
          <picture className="hero__picture">
            <source type="image/webp" srcSet="/img/salad-480.webp 480w, /img/salad-960.webp 960w" sizes="(min-width: 760px) 46vw, 100vw" />
            <img src="/img/salad-480.jpg" alt="Салат с авокадо и томатами" width="960" height="640" fetchPriority="high" />
          </picture>
        </section>
        <section id="catalog" className="screen" tabIndex={-1} aria-labelledby="menu-title">
          <div className="menu-head"><div><h2 id="menu-title">Блюда в ресторане</h2>
            {selected&&<p className="muted">{selected.address} · {selected.hours}</p>}</div>
            <div className="filters"><label htmlFor="restaurant">Ресторан</label>
              <select id="restaurant" value={selected?.id ?? ''} disabled={!restaurants.length}
                onChange={e=>{setChoice(Number(e.target.value));setMenuPage(1);}}>
                {!restaurants.length&&<option value="">Ресторан не выбран</option>}
                {restaurants.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              <label htmlFor="dish-search">Название блюда</label>
              <input id="dish-search" type="search" value={search} maxLength={150} placeholder="Например, салат" onChange={e=>{setSearch(e.target.value);setMenuPage(1);}} />
              <label htmlFor="menu-sort">Сортировка</label>
              <select id="menu-sort" value={sort} onChange={e=>{setSort(e.target.value);setMenuPage(1);}}>
                <option value="default">По умолчанию</option><option value="price-asc">Сначала дешевле</option>
                <option value="price-desc">Сначала дороже</option>
              </select>
            </div></div>
          {(restaurantState.error || menu.error) && <div className="feedback feedback--error" role="alert"><p>Каталог недоступен.</p>
            <button className="button" onClick={()=>setRevision(revision+1)}>Повторить</button></div>}
          {!restaurantState.error&&!menu.error&&!menu.value&&<p role="status">{restaurantState.value?.length===0?'Нет ресторанов.':'Загружаем меню…'}</p>}
          {menu.value?.length===0&&<p role="status">Блюда по этому запросу не найдены.</p>}
          <div className="grid">{orderedMenu?.slice((visiblePage-1)*pageSize,visiblePage*pageSize).map(item=><Dish key={item.id} item={item} add={add} busy={busy}/>)}</div>
          {lastMenuPage>1 && <nav className="actions" aria-label="Страницы каталога">
            <button type="button" className="button button--secondary" disabled={visiblePage===1}
              onClick={()=>setMenuPage(visiblePage-1)}>Предыдущая страница</button>
            <span aria-live="polite">Страница {visiblePage} из {lastMenuPage}</span>
            <button type="button" className="button button--secondary" disabled={visiblePage===lastMenuPage}
              onClick={()=>setMenuPage(visiblePage+1)}>Следующая страница</button>
          </nav>}
        </section>
      </>}
      {page==='account' && (checking?<p role="status">Проверяем сессию…</p>:<Account profile={profile} busy={busy} login={login}
        logout={()=>act(async()=>{await send('/auth/logout',{method:'POST'});clearSession();})}/>)}
      {['cart','orders','work'].includes(page) && !checking && !profile && <section className="panel">
        <h2>{pages[page]}</h2><p>Войдите, чтобы продолжить.</p><a className="button" href="#account">Войти</a></section>}
      {['cart','orders','work'].includes(page) && checking && <p role="status">Проверяем сессию…</p>}
      {customer&&page==='cart'&&<Cart cart={cart} restaurants={restaurants} names={names} busy={busy} checkout={checkout}
        change={(id,delta)=>act(()=>setItems(cart.restaurantId,changeQuantity(cart.items,id,delta)))}
        clear={()=>act(()=>setItems(cart.restaurantId,[]))}/>}
      {customer&&page==='orders'&&<Orders current={current} orders={orders} restaurants={restaurants} busy={busy}
        open={id=>act(async()=>{const order=await send('/orders/'+id);setOrders(list=>list.map(x=>x.id===id?order:x));setCurrent(id);})}
        pay={id=>act(async()=>{await send('/orders/'+id+'/payments',{method:'POST',body:{method:'DEMO'}});setOrders(await send('/orders'));setNotice('Учебная оплата выполнена.');})}
        cancel={(id,reason,close)=>act(async()=>{await send('/orders/'+id+'/cancel',{method:'POST',body:{reason}});setOrders(await send('/orders'));close();setNotice('Заказ отменён.');})}/>}
      {staff&&page==='work'&&<Operations profile={profile} send={send} act={act} busy={busy}/>}
      {staff&&['cart','orders'].includes(page)&&<p>Для служебных операций откройте <a href="#work">управление</a>.</p>}
      {page==='agent'&&<Agent/>}
      <footer className="footer">RestaurantHub · Учебный проект</footer>
    </main>
    <nav className={styles.bottomNav} aria-label="Мобильная навигация">
      {(staff?['menu','work','account','agent']:['menu','cart','orders','account','agent']).map(key=><a key={key}
        href={'#'+key} aria-current={page===key?'page':undefined}><Icon name={icons[key]}/>{pages[key]}</a>)}
    </nav>
  </>;
}

createRoot(root).render(<App />);
if (import.meta.env.PROD && 'serviceWorker' in navigator && layout==='mobile') {
  navigator.serviceWorker.register('/sw.js').catch(()=>{});
}
