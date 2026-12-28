import React from 'react';
import { Link } from 'react-router-dom';
export default function Home() {
  return <section className="card hero"><p className="eyebrow">Delivery Services • Baraton, Kenya</p><h1>🚚 Baraton Express</h1>
    <p>Fast delivery around Baraton. Try the ordering, tracking and dashboard experience with fictional orders.</p><div className="actions">
      <Link className="button" to="/order">Try an order</Link>
      <Link className="button secondary" to="/track">Track sample order</Link>
      <Link className="button outline" to="/admin">Sample dashboard</Link>
    </div></section>;
}
