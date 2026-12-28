import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import Home from './pages/Home';
import Order from './pages/Order';
import Track from './pages/Track';
import Admin from './pages/Admin';

export default function App() {
  return <Router>
    <header><Link to="/">🚚 Baraton Express</Link><nav aria-label="Main"><Link to="/order">Order</Link><Link to="/track">Track</Link><Link to="/admin">Sample dashboard</Link></nav></header>
    <aside>Public preview • sample data only • no real orders, payment, account, location or dispatch</aside>
    <main><Routes>
      <Route path="/" element={<Home />} />
      <Route path="/order" element={<Order />} />
      <Route path="/track" element={<Track />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="*" element={<p>Page not found. <Link to="/">Return home</Link></p>} />
    </Routes></main>
    <footer>Baraton Express · Delivery Services by Zral</footer>
  </Router>;
}
