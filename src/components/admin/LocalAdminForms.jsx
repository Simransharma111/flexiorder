import { cloneElement, useId, useState } from 'react';
import { addDays, minor, today, trialDays, uid } from '../../utils/localAdmin';
export function Field({ label, children, ...props }) { const id = useId(); return <div className="la-field"><label htmlFor={id}>{label}</label>{children ? cloneElement(children, { id }) : <input id={id} {...props} />}</div>; }
export const formValues = event => Object.fromEntries(new FormData(event.currentTarget));
export function CustomerForm({ customer, onSave, onCancel }) {
  const [error, setError] = useState('');
  return <form className="la-card la-form" onSubmit={e => { e.preventDefault(); try { const v = formValues(e); onSave({ ...customer, ...v, id: customer?.id || `local:${uid()}`, updatedAt: new Date().toISOString() }); } catch (err) { setError(err.message); } }}>
    <h3>{customer ? 'Edit local customer details' : 'Add local customer'}</h3>
    <p>Edits stay in this browser. They do not change restaurant accounts.</p>
    <Field label="Restaurant / business name" name="name" required maxLength={150} defaultValue={customer?.name} />
    <Field label="Owner name" name="owner" maxLength={150} defaultValue={customer?.owner} />
    <Field label="Billing email" name="email" type="email" maxLength={200} defaultValue={customer?.email} />
    <Field label="Phone" name="phone" maxLength={30} defaultValue={customer?.phone} />
    <Field label="Billing address" name="address" maxLength={500} defaultValue={customer?.address} />
    <Field label="Customer GSTIN (optional)" name="gstin" pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]" defaultValue={customer?.gstin} />
    <Field label="Notes (local, not encrypted)"><textarea name="notes" maxLength={5000} defaultValue={customer?.notes} /></Field>
    <Field label="Staff details (manual; no account access)"><textarea name="staff" maxLength={3000} defaultValue={customer?.staff} placeholder="Name, role and contact if necessary" /></Field>
    {error && <p role="alert">{error}</p>}<div className="la-actions"><button>Save customer</button><button type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}
export function SubscriptionForm({ customer, onSave }) {
  const sub = customer.subscription || {};
  const [error, setError] = useState('');
  const [extension, setExtension] = useState(7);
  let days = null; try { days = trialDays(sub.trialEnd); } catch { /* Invalid saved date is visible in form. */ }
  return <section className="la-card"><h3>Subscription & free trial</h3><p>Local agreement only. Does not activate, charge or restrict the live restaurant.</p>
    <form className="la-form" onSubmit={e => { e.preventDefault(); try { const v = formValues(e); minor(v.price); for (const key of ['start', 'trialEnd', 'renewal']) if (v[key]) addDays(v[key], 0); if (v.status === 'trial' && (!v.start || !v.trialEnd || v.trialEnd < v.start)) throw new Error('A trial needs a start date and an end date on or after it.'); onSave({ ...customer, subscription: v }); setError(''); } catch (err) { setError(err.message); } }}>
      <Field label="Package name" name="plan" defaultValue={sub.plan || ''} maxLength={100} required />
      <Field label="Subscription status"><select name="status" defaultValue={sub.status || 'free'}><option value="free">Free</option><option value="trial">Free trial</option><option value="paid">Paid plan (not payment proof)</option><option value="ended">Ended</option></select></Field>
      <Field label="Customer-specific price (INR)" name="price" type="number" min="0" step="0.01" required defaultValue={sub.price || '0'} />
      <Field label="Billing cycle"><select name="cycle" defaultValue={sub.cycle || 'month'}><option value="month">Monthly</option><option value="year">Yearly</option><option value="once">One-time</option></select></Field>
      <Field label="Billing / trial start" name="start" type="date" defaultValue={sub.start || ''} />
      <Field label="Trial ends" name="trialEnd" type="date" defaultValue={sub.trialEnd || ''} />
      <Field label="Renewal / payment due" name="renewal" type="date" defaultValue={sub.renewal || ''} />
      <button>Save subscription</button>
    </form>
    <p>{sub.status === 'trial' && days !== null ? days < 0 ? `Trial expired ${-days} days ago` : `${days} days remaining (ends ${sub.trialEnd})` : 'No active local trial'}</p>
    <div className="la-actions"><Field label="Trial days"><input type="number" min="1" max="3650" value={extension} onChange={e => setExtension(e.target.value)} /></Field><button type="button" onClick={() => { try { const n = Number(extension); if (!Number.isInteger(n) || n < 1 || n > 3650) throw new Error('Choose 1–3650 days.'); const start = sub.trialEnd && sub.trialEnd > today() ? sub.trialEnd : today(); onSave({ ...customer, subscription: { ...sub, status: 'trial', plan: sub.plan || 'Free trial', price: sub.price || '0', start: sub.start || today(), trialEnd: addDays(start, n) } }); setError(''); } catch (err) { setError(err.message); } }}>Activate / extend trial</button></div>
    {error && <p role="alert">{error}</p>}
  </section>;
}
export function Catalogue({ data, save }) {
  const [editing, setEditing] = useState(null), [error, setError] = useState('');
  return <section className="la-card"><h2>Charge catalogue</h2><p>Reusable prices in INR. Invoice items retain a snapshot when saved.</p><form key={editing?.id || 'new'} className="la-form" onSubmit={e => { e.preventDefault(); try { const v = formValues(e); minor(v.price); const rate = Number(v.rate); if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new Error('Invalid GST rate.'); const item = { ...v, id: editing?.id || uid() }; save({ ...data, catalogue: [...data.catalogue.filter(c => c.id !== item.id), item] }); setEditing(null); e.currentTarget.reset(); setError(''); } catch (err) { setError(err.message); } }}>
    <Field label="Charge name" name="name" required maxLength={200} defaultValue={editing?.name} />
    <Field label="Catalogue price (INR)" name="price" type="number" min="0" step="0.01" required defaultValue={editing?.price} />
    <Field label="GST rate (%)" name="rate" type="number" min="0" max="100" step="0.01" defaultValue={editing?.rate || '0'} required />
    <Field label="HSN / SAC (optional)" name="sac" maxLength={20} defaultValue={editing?.sac} />
    <div className="la-actions"><button>{editing ? 'Update charge' : 'Add charge'}</button>{editing && <button type="button" onClick={() => setEditing(null)}>Cancel edit</button>}</div>
  </form>{error && <p role="alert">{error}</p>}<ul className="la-list">{data.catalogue.map(c => <li key={c.id}><strong>{c.name}</strong><span>INR {c.price} · {c.rate}% GST</span><div className="la-actions"><button onClick={() => setEditing(c)}>Edit {c.name}</button><button onClick={() => { try { save({ ...data, catalogue: data.catalogue.filter(i => i.id !== c.id) }); if (editing?.id === c.id) setEditing(null); } catch (err) { setError(err.message); } }}>Remove {c.name}</button></div></li>)}</ul></section>;
}
