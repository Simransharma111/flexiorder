// Local administrative records only. This module never calls an API.
export const LOCAL_ADMIN_VERSION = 1;
export const today = () => new Date().toLocaleDateString('en-CA');
export const uid = () => crypto.randomUUID();
export const money = cents => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(cents / 100);
export function minor(value) {
  const raw = String(value ?? '').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw)) throw new Error('Enter a non-negative amount with at most two decimal places.');
  return Number(raw.split('.')[0]) * 100 + Number((raw.split('.')[1] || '').padEnd(2, '0'));
}
export function addDays(date, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(days) || Math.abs(days) > 36500) throw new Error('Enter a valid date and number of days.');
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== date) throw new Error('Invalid calendar date.');
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}
export function trialDays(end, now = today()) {
  if (!end) return null;
  addDays(end, 0); addDays(now, 0);
  return Math.ceil((Date.parse(end) - Date.parse(now)) / 86400000);
}
export function invoiceTotals(items, mode = 'none', taxKind = 'igst', discountValue = '') {
  if (!['none', 'included', 'excluded'].includes(mode) || !['igst', 'split'].includes(taxKind)) throw new Error('Invalid tax treatment.');
  if (!items.length) throw new Error('Add at least one invoice item.');
  const discount = minor(discountValue === '' ? '0' : discountValue);
  const subtotal = items.reduce((sum, item) => sum + minor(item.price) * Number(item.quantity), 0);
  if (!Number.isSafeInteger(subtotal) || subtotal < 0 || subtotal > 999999999999 || discount > subtotal) throw new Error('Discount cannot exceed the item subtotal.');
  let allocated = 0, cumulative = 0;
  let base = 0, tax = 0, total = 0;
  const lines = items.map(item => {
    const price = minor(item.price), qty = Number(item.quantity), rate = Number(item.rate);
    if (!item.name?.trim() || item.name.length > 200 || !Number.isSafeInteger(qty) || qty < 1 || qty > 100000 || !Number.isFinite(rate) || rate < 0 || rate > 100 || !/^\d{1,3}(\.\d{1,2})?$/.test(String(item.rate))) throw new Error('Items need a name, whole quantity and GST rate from 0 to 100 (two decimals maximum).');
    const originalGross = price * qty;
    cumulative += originalGross;
    const nextAllocated = subtotal ? Math.round(discount * (cumulative / subtotal)) : 0;
    const lineDiscount = nextAllocated - allocated; allocated = nextAllocated;
    const gross = originalGross - lineDiscount;
    const lineTax = mode === 'included' ? gross - Math.round(gross * 10000 / (10000 + Math.round(rate * 100))) : mode === 'excluded' ? Math.round(gross * Math.round(rate * 100) / 10000) : 0;
    const lineBase = mode === 'included' ? gross - lineTax : gross;
    const lineTotal = lineBase + lineTax;
    if (!Number.isSafeInteger(lineTotal) || lineTotal > 999999999999) throw new Error('Invoice amount is too large.');
    base += lineBase; tax += lineTax; total += lineTotal;
    return { ...item, originalGross, discount: lineDiscount, base: lineBase, tax: lineTax, total: lineTotal };
  });
  if (!Number.isSafeInteger(total) || total > 999999999999) throw new Error('Invoice amount is too large.');
  return { lines, subtotal, discount, base, tax, total, igst: taxKind === 'igst' ? tax : 0, cgst: taxKind === 'split' ? Math.floor(tax / 2) : 0, sgst: taxKind === 'split' ? tax - Math.floor(tax / 2) : 0 };
}
export function emptyAdminData() {
  return { version: 1, revision: 0, customers: [], catalogue: [], invoices: [], payments: [], costs: [], communications: [], templates: [{ id: 'welcome', name: 'Welcome & plan', subject: 'Welcome to {{brand}} — {{restaurant}}', body: 'Hello {{owner}},\n\nThank you for choosing {{brand}} for {{restaurant}}.\nYour plan: {{plan}}\nAgreed price: {{price}}\nBilling starts: {{billingStart}}\nTrial ends: {{trialEnd}}\n\nPlease contact us if any details need updating.\nThank you,\n{{brand}}' }], supplier: { name: '', address: '', email: '', gstin: '' } };
}
export function storageKey(adminId) {
  if (!adminId || typeof adminId !== 'string') throw new Error('Administrator identity unavailable; local records are disabled.');
  return `flexiorder.local-admin.v1:${encodeURIComponent(adminId)}`;
}
export function readAdminData(adminId, storage = localStorage) {
  const raw = storage.getItem(storageKey(adminId));
  if (!raw) return emptyAdminData();
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('Local records are unreadable. Export the raw backup before clearing storage.'); }
  if (data.version !== 1 || !Number.isSafeInteger(data.revision) || !['customers', 'catalogue', 'invoices', 'payments', 'costs', 'communications', 'templates'].every(key => Array.isArray(data[key])) || !data.supplier) throw new Error('Unsupported or damaged local records. Do not overwrite them.');
  const text = value => value === undefined || typeof value === 'string';
  if (!data.customers.every(c => c && typeof c.id === 'string' && typeof c.name === 'string' && ['owner', 'email', 'phone', 'address', 'notes', 'staff'].every(k => text(c[k])) && (!c.usage || (Array.isArray(c.usage) && c.usage.every(r => r && typeof r.metric === 'string' && Number.isSafeInteger(r.count))))) || !data.catalogue.every(c => c && typeof c.id === 'string' && typeof c.name === 'string') || !data.invoices.every(i => i && typeof i.id === 'string' && typeof i.number === 'string' && typeof i.date === 'string' && i.customer && i.supplier && Array.isArray(i.items) && Array.isArray(i.totals?.lines) && ['base', 'tax', 'total'].every(k => Number.isSafeInteger(i.totals[k]))) || !['payments', 'costs'].every(k => data[k].every(r => r && typeof r.id === 'string' && typeof r.date === 'string' && Number.isSafeInteger(r.amount) && r.amount > 0)) || !data.templates.every(t => t && typeof t.id === 'string' && typeof t.subject === 'string' && typeof t.body === 'string') || !data.communications.every(c => c && typeof c.id === 'string' && typeof c.subject === 'string' && typeof c.body === 'string') || !['name', 'address', 'email', 'gstin'].every(k => typeof data.supplier[k] === 'string')) throw new Error('Damaged local record fields. Export recovery data before clearing storage.');
  return data;
}
export function saveAdminData(adminId, next, expectedRevision, storage = localStorage) {
  const current = readAdminData(adminId, storage);
  if (current.revision !== expectedRevision) throw new Error('Records changed in another tab. Reload records before saving again.');
  const saved = { ...next, version: 1, revision: current.revision + 1 };
  storage.setItem(storageKey(adminId), JSON.stringify(saved));
  return saved;
}
export function sourceCustomers(hotels = []) {
  return hotels.filter(h => h?._id).map(h => ({ id: `restaurant:${h._id}`, sourceId: h._id, ownerId: typeof h.owner === 'object' ? h.owner?._id : h.owner, name: h.name || 'Unnamed restaurant', owner: h.owner?.name || '', email: h.owner?.email || '', phone: h.phone || '', address: h.address || '', source: 'Server directory', registeredAt: null, lastUsed: null }));
}
export function mergedCustomers(hotels, data) {
  const overrides = new Map(data.customers.map(c => [c.id, c]));
  const sources = sourceCustomers(hotels);
  return [...sources.map(c => ({ ...c, ...(overrides.get(c.id) || {}), source: c.source, sourceId: c.sourceId, sourceRecord: c })), ...data.customers.filter(c => !sources.some(s => s.id === c.id)).map(c => ({ ...c, source: c.sourceId ? 'Source-linked local record; source unavailable' : 'Local customer' }))];
}
export function totalsFor(data, customerId) {
  const match = row => !customerId || row.customerId === customerId;
  const invoices = data.invoices.filter(match);
  const billed = invoices.reduce((sum, i) => sum + i.totals.total, 0);
  const payments = data.payments.filter(match).reduce((sum, p) => sum + p.amount, 0);
  const costs = data.costs.filter(match).reduce((sum, c) => sum + c.amount, 0);
  const netSales = invoices.reduce((sum, i) => sum + i.totals.base, 0);
  return { billed, payments, costs, outstanding: billed - payments, contribution: netSales - costs };
}
export function personalize(template, values) {
  const missing = new Set();
  const result = template.replace(/\{\{(\w+)\}\}/g, (_, key) => { const value = values[key]; if (value === undefined || value === null || value === '') { missing.add(key); return `[Missing ${key}]`; } return String(value); });
  return { text: result, missing: [...missing] };
}
export function mailtoDraft(email, subject, body) {
  if (!/^[^\s@?,&#]+@[^\s@?,&#]+\.[^\s@?,&#]+$/.test(email) || /[\r\n]/.test(subject)) throw new Error('Provide a valid email and a single-line subject.');
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
