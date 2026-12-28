import React, {useState} from 'react';
import { Link } from 'react-router-dom';
export default function Order() {
  const [item, setItem] = useState('Sample groceries');
  const [location, setLocation] = useState('Sample residence');
  const [submitted, setSubmitted] = useState(false);
  return <section className="card"><h1>Place a sample order</h1>
    <p>Choose fictional items and locations. Do not provide any real personal information; no data leaves this browser.</p>
    <form onSubmit={e => { e.preventDefault(); setSubmitted(true); }}>
      <label>Sample item<select value={item} onChange={e => {setItem(e.target.value); setSubmitted(false);}}><option>Sample groceries</option><option>Sample parcel</option><option>Sample stationery</option></select></label>
      <label>Sample destination<select value={location} onChange={e => {setLocation(e.target.value); setSubmitted(false);}}><option>Sample residence</option><option>Sample campus gate</option></select></label>
      <button type="submit">Simulate order</button>
    </form>
    {submitted && <div role="status" className="notice"><strong>Sample order BE-DEMO-1001</strong><p>{item} to {location}. No order was sent.</p><Link to="/track">View sample tracking</Link></div>}
    <p><button disabled>Pay with M-Pesa (disabled)</button></p>
  </section>;
}
