import React, { useEffect, useState } from 'react';
import { orderLabels, priceLabel } from './api.js';

const nextStatus = { PAID: 'ACCEPTED', ACCEPTED: 'COOKING', COOKING: 'READY', READY: 'COMPLETED' };
const fields = {
  restaurant: [['name','Название'],['address','Адрес'],['hours','Часы работы']],
  dish: [['name','Название'],['categoryId','ID категории','number'],['restaurantId','ID ресторана','number'],
    ['ingredients','Состав'],['price','Цена, BYN','price']],
};

function EntityForm({ title, schema, onSubmit, busy }) {
  return <form aria-label={title} className="panel form" onSubmit={event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    for (const [key,,type] of schema) {
      if (type) data[key] = Number(data[key]);
    }
    onSubmit(data);
  }}>
    <h3>{title}</h3>
    {schema.map(([name,label,type]) => <label key={name}>{label}
      <input name={name} type={type ? 'number' : 'text'} required
        step={type === 'price' ? '.01' : undefined} min={type === 'price' ? '.01' : type ? '1' : undefined} />
    </label>)}
    <button className="button" disabled={busy}>Сохранить</button>
  </form>;
}

export function Operations({ profile, send, act, busy }) {
  const [queue, setQueue] = useState([]);
  const [report, setReport] = useState(null);
  const [created, setCreated] = useState('');
  const [failed, setFailed] = useState(false);
  const employee = profile.role === 'EMPLOYEE';
  useEffect(() => {
    if (!employee) return;
    let active = true;
    send('/staff/orders').then(data => { if (active) setQueue(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  },[employee,send]);
  const admin = profile.role === 'ADMIN';
  const [managed,setManaged]=useState([]);
  const [deleteId,setDeleteId]=useState(null);
  useEffect(()=>{
    if (!admin) return;
    let active=true;
    send('/admin/menu').then(items=>{if(active)setManaged(items);})
      .catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[admin,send]);
  return <section className="screen">
    <h2>{employee ? 'Очередь ресторана' : 'Управление сетью'}</h2>
    {employee && <div className="stack">
      {failed && <p role="alert">Не удалось загрузить очередь.</p>}
      {!failed && queue.length === 0 && <p>Открытых заказов нет.</p>}
      {queue.map(order => <article className="panel" key={order.id}>
        <h3>Заказ №{order.id}</h3><p>{orderLabels[order.status]} · {priceLabel(order.total)}</p>
        <button className="button" disabled={busy} onClick={() => act(async () => {
          await send('/orders/' + order.id + '/status', {method:'PATCH',body:{status:nextStatus[order.status]}});
          setQueue(await send('/staff/orders'));
        })}>Перевести в «{orderLabels[nextStatus[order.status]]}»</button>
      </article>)}
    </div>}
    {admin && <div className="grid">
      <EntityForm title="Новый ресторан" schema={fields.restaurant} busy={busy} onSubmit={body => act(async () => {
        const response = await send('/admin/restaurants',{method:'POST',body});
        setCreated('Создан ресторан №' + response.id);
      })} />
      <EntityForm title="Опубликовать ресторан" schema={[[ 'id','ID ресторана','number' ]]} busy={busy}
        onSubmit={({id}) => act(async () => {
          await send('/admin/restaurants/'+id,{method:'PATCH',body:{published:true}});
          setCreated('Ресторан №' + id + ' опубликован');
        })} />
      <EntityForm title="Новое блюдо" schema={fields.dish} busy={busy} onSubmit={body => act(async () => {
        const response=await send('/admin/menu',{method:'POST',body});
        setManaged(await send('/admin/menu'));
        setCreated('Добавлена позиция №' + response.id);
      })} />
      <EntityForm title="Изменить цену и открыть продажу" schema={[[ 'id','ID позиции','number' ],['price','Цена, BYN','price']]}
        busy={busy} onSubmit={({id,price}) => act(async () => {
          await send('/admin/menu/'+id,{method:'PUT',body:{price,available:true}});
          setManaged(await send('/admin/menu'));
          setCreated('Позиция №' + id + ' обновлена');
        })} />
    </div>}
    {admin && <section className="stack" aria-label="Позиции меню">
      <h3>Позиции меню</h3>
      {failed && <p role="alert">Не удалось загрузить позиции.</p>}
      {managed.map(item=><article className="panel" key={item.id}>
        <h4>{item.name}</h4><p>Позиция №{item.id} · {priceLabel(item.price)}</p>
        {deleteId===item.id ? <div className="actions">
          <button className="button" disabled={busy} onClick={()=>act(async()=>{
            await send('/admin/menu/'+item.id,{method:'DELETE'});
            setManaged(items=>items.filter(row=>row.id!==item.id));
            setDeleteId(null);
          })}>Подтвердить удаление</button>
          <button className="button button--secondary" onClick={()=>setDeleteId(null)}>Оставить позицию</button>
        </div> : <button className="button button--secondary" onClick={()=>setDeleteId(item.id)}>Удалить позицию</button>}
      </article>)}
    </section>}
    <p role="status">{created}</p>
    {!employee && <form className="panel form" onSubmit={event => {
      event.preventDefault();
      const query = new URLSearchParams(new FormData(event.currentTarget));
      act(async () => setReport(await send('/reports/restaurants?'+query)));
    }}>
      <h3>Отчёт по выполненным заказам</h3>
      <label>С даты <input name="from" type="date" required /></label>
      <label>По дату <input name="to" type="date" required /></label>
      <button className="button" disabled={busy}>Показать отчёт</button>
      {report?.map(row => <p key={row.restaurantId}>Ресторан №{row.restaurantId} · {row.completedOrders} заказов · {priceLabel(row.revenue)} · средний чек {priceLabel(row.averageCheck)}</p>)}
    </form>}
  </section>;
}
