import { useState } from 'react';
import { invoiceTotals, minor, money, today, uid, totalsFor } from '../../utils/localAdmin';
import { downloadAdminInvoice } from '../../utils/localAdminPdf';
import { Field, formValues } from './LocalAdminForms';
const blankItem = () => ({ id: uid(), name: '', price: '0', quantity: 1, rate: '0', sac: '' });
export function Billing({ customer, data, save }) {
  const [items, setItems] = useState([blankItem()]), [mode, setMode] = useState('none'), [taxKind, setTaxKind] = useState('igst'), [error, setError] = useState('');
  const [notes, setNotes] = useState(''), [date, setDate] = useState(today()), [dueDate, setDueDate] = useState('');
  const [discount, setDiscount] = useState('');
  const [draftId, setDraftId] = useState(null);
  const [invoiceId, setInvoiceId] = useState(uid), [placeOfSupply, setPlaceOfSupply] = useState('');
  const savedSnapshot = data.invoices.find(i => i.id === invoiceId);
  let totals, calculationError; try { totals = invoiceTotals(items, mode, taxKind, discount); } catch (err) { calculationError = err.message; }
  const patch = (id, key, value) => setItems(items.map(i => i.id === id ? { ...i, [key]: value } : i));
  const invoices = data.invoices.filter(i => i.customerId === customer.id);
  const saveInvoice = () => {
    try {
      if (!totals) throw new Error(calculationError);
      if (!data.supplier.name.trim() || !data.supplier.address.trim()) throw new Error('Save supplier name and address in Settings first.');
      if (!customer.address?.trim()) throw new Error('Add the customer billing address first.');
      if (!date || (dueDate && dueDate < date)) throw new Error('Choose an invoice date and due date on or after it.');
      if (mode !== 'none' && !placeOfSupply.trim()) throw new Error('Enter the place of supply for a GST invoice.');
      if (mode !== 'none' && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(data.supplier.gstin)) throw new Error('GST invoices need the supplier GSTIN in Settings.');
      if (data.invoices.some(i => i.id === invoiceId)) throw new Error('This snapshot is already saved. Copy it to the builder to create a new invoice.');
      const id = invoiceId;
      const invoice = { id, number: `FO${id.replaceAll('-', '').slice(0, 14).toUpperCase()}`, customerId: customer.id, customer: { name: customer.name, email: customer.email, address: customer.address, gstin: customer.gstin || '' }, supplier: { ...data.supplier }, items, mode, taxKind, totals, date, dueDate, notes, placeOfSupply, discount, createdAt: new Date().toISOString() };
      save({ ...data, invoices: [...data.invoices, invoice], customers: data.customers.map(c => c.id === customer.id ? { ...c, invoiceDraft: null } : c) }); setDraftId(null); setError('');
    } catch (err) { setError(err.message); }
  };
  const storeDraft = () => { try { const draft = { items, mode, taxKind, date, dueDate, notes, placeOfSupply, discount }; save({ ...data, customers: [...data.customers.filter(c => c.id !== customer.id), { ...customer, sourceRecord: undefined, invoiceDraft: draft }] }); setDraftId('saved'); setError(''); } catch (err) { setError(err.message); } };
  const loadDraft = d => { setInvoiceId(uid()); setDiscount(d.discount || ''); setPlaceOfSupply(d.placeOfSupply || ''); setItems(d.items.map(i => ({ ...i, id: uid() }))); setMode(d.mode); setTaxKind(d.taxKind); setDate(d.date); setDueDate(d.dueDate); setNotes(d.notes); setDraftId('loaded'); };
  return <><section className="la-card"><h3>Invoice builder</h3><p>Editable local draft. Saving creates a fixed historical snapshot; use “Copy to builder” for a new invoice. Local references are not a coordinated tax invoice sequence.</p>
    <div className="la-grid"><Field label="Invoice date" type="date" value={date} onChange={e => setDate(e.target.value)} /><Field label="Due date" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
      <Field label="GST treatment"><select value={mode} onChange={e => setMode(e.target.value)}><option value="none">No GST</option><option value="excluded">GST excluded — add tax</option><option value="included">GST included in prices</option></select></Field>
      <Field label="Place of supply (GST invoices)" value={placeOfSupply} onChange={e => setPlaceOfSupply(e.target.value)} maxLength={100} /><Field label="GST breakdown"><select value={taxKind} onChange={e => setTaxKind(e.target.value)} disabled={mode === 'none'}><option value="igst">IGST</option><option value="split">CGST + SGST</option></select></Field></div>
    <div className="la-actions"><Field label="Add catalogue charge"><select value="" onChange={e => { const c = data.catalogue.find(i => i.id === e.target.value); if (c) setItems([...items.filter(i => i.name), { ...c, id: uid(), price: customer.prices?.[c.id] ?? c.price, quantity: 1 }]); }}><option value="">Choose charge</option>{data.catalogue.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
    <button onClick={() => setItems([...items, blankItem()])}>Add custom item</button><button disabled={!customer.subscription?.plan} onClick={() => setItems([...items.filter(i => i.name), { ...blankItem(), name: customer.subscription.plan, price: customer.subscription.price || '0' }])}>Add subscription price</button></div>
    {items.map((item, index) => <div className="la-item" key={item.id}><h4>Item {index + 1}</h4><div className="la-grid">
      <Field label={`Item ${index + 1} description`} value={item.name} maxLength={200} onChange={e => patch(item.id, 'name', e.target.value)} />
      <Field label={`Item ${index + 1} price`} type="number" min="0" step="0.01" value={item.price} onChange={e => patch(item.id, 'price', e.target.value)} />
      <Field label={`Item ${index + 1} quantity`} type="number" min="1" step="1" value={item.quantity} onChange={e => patch(item.id, 'quantity', e.target.value)} />
      <Field label={`Item ${index + 1} GST rate`} type="number" min="0" max="100" step="0.01" value={item.rate} disabled={mode === 'none'} onChange={e => patch(item.id, 'rate', e.target.value)} />
      <Field label={`Item ${index + 1} HSN / SAC`} maxLength={20} value={item.sac} onChange={e => patch(item.id, 'sac', e.target.value)} />
      <button onClick={() => setItems(items.filter(i => i.id !== item.id))}>Remove item {index + 1}</button></div></div>)}
    <Field label="Discount (INR, optional)" type="number" min="0" step="0.01" value={discount} onChange={e => setDiscount(e.target.value)} /><p>Discount applies to item prices before tax calculation; included-GST prices retain their tax-inclusive basis.</p><Field label="Invoice notes"><textarea value={notes} maxLength={3000} onChange={e => setNotes(e.target.value)} /></Field>
    {totals ? <div className="la-totals"><span>Base {money(totals.base)}</span>{totals.discount > 0 && <span>Discount {money(totals.discount)}</span>}{mode !== 'none' && <span>GST {money(totals.tax)}</span>}<strong>Total {money(totals.total)}</strong></div> : <p>{calculationError}</p>}
    <div className="la-actions"><button onClick={storeDraft}>Save draft locally</button>{customer.invoiceDraft && <button onClick={() => loadDraft(customer.invoiceDraft)}>Load saved draft</button>}<button disabled={!totals || Boolean(savedSnapshot)} onClick={saveInvoice}>Save invoice snapshot</button></div>{draftId && <p>Draft {draftId} locally.</p>}{error && <p role="alert">{error}</p>}
  </section><section className="la-card"><h3>Billing history</h3>{!invoices.length && <p>No locally saved invoices.</p>}<ul className="la-list">{invoices.map(i => <li key={i.id}><strong>{i.number}</strong><span>{i.date} · {money(i.totals.total)} · Recorded balance {money(i.totals.total - data.payments.filter(p => p.invoiceId === i.id).reduce((s, p) => s + p.amount, 0))}</span><div className="la-actions"><button onClick={async () => { try { await downloadAdminInvoice(i); } catch (err) { setError(err.message); } }}>PDF {i.number}</button><button onClick={() => loadDraft(i)}>Copy to builder</button></div></li>)}</ul></section><PaymentCost customer={customer} data={data} save={save} /></>;
}
export function PaymentCost({ customer, data, save }) {
  const [error, setError] = useState('');
  const record = (e, kind) => { e.preventDefault(); try { const v = formValues(e), amount = minor(v.amount); if (amount <= 0) throw new Error('Amount must be greater than zero.'); if (kind === 'payments') { const invoice = data.invoices.find(i => i.id === v.invoiceId && i.customerId === customer.id); if (!invoice) throw new Error('Choose an invoice.'); const remaining = invoice.totals.total - data.payments.filter(p => p.invoiceId === invoice.id).reduce((s, p) => s + p.amount, 0); if (amount > remaining) throw new Error('Payment exceeds this invoice’s recorded balance.'); } save({ ...data, [kind]: [...data[kind], { ...v, amount, customerId: customer.id, id: uid(), recordedAt: new Date().toISOString(), verified: false }] }); e.currentTarget.reset(); setError(''); } catch (err) { setError(err.message); } };
  const totals = totalsFor(data, customer.id);
  return <section className="la-card"><h3>Payments & operating costs</h3><p>Manual local records, not verified transactions. Contribution = invoiced value excluding GST − recorded costs; it is not audited profit.</p><div className="la-grid">
    <form className="la-form" onSubmit={e => record(e, 'payments')}><h4>Record payment</h4><Field label="Payment invoice"><select name="invoiceId" required><option value="">Select invoice</option>{data.invoices.filter(i => i.customerId === customer.id).map(i => <option key={i.id} value={i.id}>{i.number}</option>)}</select></Field><Field label="Payment amount (INR)" name="amount" type="number" min="0.01" step="0.01" required /><Field label="Payment date" name="date" type="date" required defaultValue={today()} /><Field label="Method"><select name="method"><option>Cash</option><option>Bank transfer</option><option>UPI</option><option>Other</option></select></Field><Field label="Payment reference" name="reference" maxLength={200} /><button>Record unverified payment</button></form>
    <form className="la-form" onSubmit={e => record(e, 'costs')}><h4>Add operating cost</h4><Field label="Cost description" name="description" required maxLength={200} /><Field label="Cost amount (INR)" name="amount" type="number" min="0.01" step="0.01" required /><Field label="Cost date" name="date" type="date" required defaultValue={today()} /><button>Save cost</button></form>
    </div><div className="la-totals"><span>Recorded payments {money(totals.payments)}</span><span>Costs {money(totals.costs)}</span><strong>Contribution {money(totals.contribution)}</strong></div>{error && <p role="alert">{error}</p>}
    <h4>Recorded transactions</h4><ul className="la-list">{[...data.payments.filter(p => p.customerId === customer.id).map(p => ({ ...p, label: `Unverified payment · ${p.method}` })), ...data.costs.filter(c => c.customerId === customer.id).map(c => ({ ...c, label: `Cost · ${c.description}` }))].sort((a, b) => b.date.localeCompare(a.date)).map(r => <li key={r.id}><strong>{r.label}</strong><span>{r.date} · {money(r.amount)} {r.reference}</span></li>)}</ul>
  </section>;
}
