import React, {useState} from 'react';
const sample = [{id:'BE-DEMO-1001',item:'Sample groceries',location:'Sample residence',status:'picked'}, {id:'BE-DEMO-1002',item:'Sample parcel',location:'Sample campus gate',status:'pending'}];
export default function Admin() {
  const [orders,setOrders] = useState(sample);
  const updateStatus = (id,status) => setOrders(rows => rows.map(row => row.id===id ? {...row,status} : row));
  return <section className="card"><h1>Sample admin dashboard</h1><p>Fictional orders only; not a real administrative account. Updates are temporary in this browser.</p>
    {orders.map(order => <article className="order" key={order.id}><strong>{order.id} · {order.item}</strong><p>{order.location}</p><p role="status">Status: {order.status}</p>
    <div className="actions">{['picked','on the way','delivered'].map(status => <button key={status} onClick={() => updateStatus(order.id,status)}>{status}</button>)}</div></article>)}
  </section>;
}
