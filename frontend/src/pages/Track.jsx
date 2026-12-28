import React, {useState} from 'react';
const steps = ['Order received', 'Picked up', 'On the way', 'Delivered'];
export default function Track() {
  const [step, setStep] = useState(1);
  return <section className="card"><h1>Track sample order</h1><p>Fictional order BE-DEMO-1001. No actual GPS data or rider connection.</p>
    <ol aria-label="Sample delivery progress">{steps.map((label, i) => <li key={label} className={i <= step ? 'done' : ''}>{i <= step ? '✓ ' : ''}{label}</li>)}</ol>
    <div className="actions"><button disabled={step===3} onClick={() => setStep(s => Math.min(s+1,3))}>Simulate next update</button><button className="outline" onClick={() => setStep(1)}>Reset</button></div>
    <p role="status">Sample status: {steps[step]}</p>
  </section>;
}
