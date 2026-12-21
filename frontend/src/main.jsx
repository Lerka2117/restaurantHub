import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getJson, menuUrl, priceLabel } from './api.js';
import './style.css';

const dishEmoji = ['🥗', '🍝', '🍔', '🍰', '🥣', '🥙', '🍮', '🍕'];

function useApi(url) {
  const [result, setResult] = useState({ url: null, data: null, failed: false });
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    getJson(url, controller.signal).then(data => {
      if (!controller.signal.aborted) setResult({ url, data, failed: false });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ url, data: null, failed: true });
    });
    return () => controller.abort();
  }, [url]);
  return result.url === url ? result : { data: null, failed: false };
}

function DishCard({ dish }) {
  const [opened, setOpened] = useState(false);
  const detail = useApi(opened ? '/api/v1/menu/' + dish.id : null);
  return (
    <article className="card">
      <div className="food" aria-hidden="true">{dishEmoji[dish.id - 1] ?? '🍽️'}</div>
      <div className="card-body">
        <p className="category">{dish.category}</p>
        <h3>{dish.name}</h3>
        <p className="price">{priceLabel(dish.price)}</p>
        <details onToggle={event => setOpened(event.currentTarget.open)}>
          <summary>Состав блюда</summary>
          {opened && <p role="status">{detail.failed ? 'Не удалось загрузить состав.'
            : detail.data?.ingredients ?? 'Загрузка…'}</p>}
        </details>
      </div>
    </article>
  );
}

function App() {
  const mobile = document.documentElement.dataset.view === 'mobile';
  const [choice, setChoice] = useState('');
  const [search, setSearch] = useState('');
  const restaurants = useApi('/api/v1/restaurants');
  const current = restaurants.data?.find(item => String(item.id) === choice) ?? restaurants.data?.[0];
  const menu = useApi(current ? menuUrl(current.id, search) : null);

  return (
    <>
      <header className="header"><div className="wrap header-inner">
        <a className="brand" href={mobile ? '/mobile.html' : '/'}>Restaurant<span>Hub</span></a>
        <nav aria-label="Основная навигация">
          <a href="#menu">Меню</a>
          <a href={mobile ? '/' : '/mobile.html'}>{mobile ? 'Веб-версия' : 'Мобильный экран'}</a>
        </nav>
      </div></header>
      <main className="wrap">
        <section className="hero">
          <div>
            <p className="eyebrow">Минск · Самовывоз</p>
            <h1>Меню RestaurantHub</h1>
            <p>Выберите ресторан и посмотрите, какие блюда можно забрать сегодня.</p>
            <a className="primary" href="#menu">Открыть меню</a>
          </div>
          <div className="hero-art" aria-hidden="true">🥗</div>
        </section>

        <section id="menu" aria-labelledby="menu-title">
          <div className="menu-head">
            <div><h2 id="menu-title">Блюда в ресторане</h2>
              {current && <p className="address">{current.address} · {current.hours}</p>}
            </div>
            <div className="filters">
              <label>Ресторан
                <select value={current ? String(current.id) : ''} disabled={!restaurants.data?.length}
                  onChange={event => setChoice(event.target.value)}>
                  {!restaurants.data?.length && <option value="">Ресторан не выбран</option>}
                  {restaurants.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label>Название блюда
                <input type="search" value={search} maxLength={150} placeholder="Например, салат"
                  onChange={event => setSearch(event.target.value)} />
              </label>
            </div>
          </div>
          {(restaurants.failed || menu.failed) && <p role="alert">Каталог недоступен. <button onClick={() => window.location.reload()}>Повторить</button></p>}
          {!restaurants.failed && !menu.failed && !menu.data && <p role="status">{restaurants.data?.length === 0 ? 'Рестораны не найдены.' : 'Загружаем меню…'}</p>}
          {menu.data?.length === 0 && <p role="status">Блюда по этому запросу не найдены.</p>}
          <div className="grid">{menu.data?.map(dish => <DishCard key={dish.id} dish={dish} />)}</div>
        </section>
      </main>
      <footer className="wrap footer">RestaurantHub · Учебный проект</footer>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
