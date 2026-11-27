import { describe, expect, it } from 'vitest';
import { addDays, trialDays, invoiceTotals, minor, emptyAdminData, readAdminData, saveAdminData, storageKey, personalize, mailtoDraft, mergedCustomers, totalsFor } from './localAdmin';
const item = (price = '100', rate = '18') => ({ name: 'Subscription', price, rate, quantity: 1 });
const memory = () => { const values = new Map(); return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) }; };
describe('local admin calculations', () => {
 it('calculates GST included, excluded and no GST in minor units', () => { expect(invoiceTotals([item('118')], 'included').total).toBe(11800); expect(invoiceTotals([item('118')], 'included').base).toBe(10000); expect(invoiceTotals([item()], 'excluded').total).toBe(11800); expect(invoiceTotals([item()], 'none').total).toBe(10000); });
 it('accepts decimal rates and splits odd tax cents without losing total', () => { const t = invoiceTotals([item('1', '9.99')], 'excluded', 'split'); expect(t.cgst + t.sgst).toBe(t.tax); expect(t.total).toBe(110); expect(invoiceTotals([item('100','8.03')], 'excluded').tax).toBe(803); });
 it('rejects negative, nonfinite, excessive precision and unsafe entries', () => { for (const value of ['-1','NaN','1.001','Infinity','']) expect(() => minor(value)).toThrow(); expect(() => invoiceTotals([{ ...item(), quantity: -1 }])).toThrow(); expect(() => invoiceTotals([])).toThrow(); });
 it('handles calendar boundaries and invalid dates', () => { expect(addDays('2028-02-28', 2)).toBe('2028-03-01'); expect(trialDays('2026-11-28','2026-11-27')).toBe(1); expect(trialDays('2026-11-26','2026-11-27')).toBe(-1); expect(() => addDays('2026-02-30',1)).toThrow(); });
 it('computes recorded profitability separately from tax and payments', () => { const data = emptyAdminData(); data.invoices=[{customerId:'a',totals:{base:10000,total:11800}}]; data.payments=[{customerId:'a',amount:5000}]; data.costs=[{customerId:'a',amount:2000}]; expect(totalsFor(data,'a')).toEqual({billed:11800,payments:5000,costs:2000,outstanding:6800,contribution:8000}); });
});
describe('local persistence boundaries', () => {
 it('isolates administrator namespaces and rejects stale writes', () => { const storage=memory(); const first=saveAdminData('a',emptyAdminData(),0,storage); expect(first.revision).toBe(1); expect(readAdminData('b',storage).revision).toBe(0); expect(() => saveAdminData('a',emptyAdminData(),0,storage)).toThrow(/another tab/); expect(() => storageKey('')).toThrow(); });
 it('rejects damaged storage rather than silently resetting', () => { const storage=memory(); storage.setItem(storageKey('a'),'{'); expect(() => readAdminData('a',storage)).toThrow(/unreadable/); const data=emptyAdminData(); data.customers=[null]; storage.setItem(storageKey('a'),JSON.stringify(data)); expect(() => readAdminData('a',storage)).toThrow(/Damaged/); });
 it('propagates storage failure', () => { expect(() => saveAdminData('a',emptyAdminData(),0,{getItem:()=>null,setItem:()=>{throw Error('Quota exceeded');}})).toThrow(/Quota/); });
 it('keeps source values separate from local overrides', () => { const data=emptyAdminData(); data.customers=[{id:'restaurant:r',name:'Local name'}]; const rows=mergedCustomers([{_id:'r',name:'Server name',owner:{_id:'u',name:'Owner'}}],data); expect(rows[0].name).toBe('Local name'); expect(rows[0].sourceRecord.name).toBe('Server name'); expect(rows[0].lastUsed).toBeNull(); });
});
describe('email drafts', () => {
 it('exposes missing fields and safely encodes handoff', () => { expect(personalize('Hello {{owner}} at {{brand}}',{owner:'Asha'})).toEqual({text:'Hello Asha at [Missing brand]',missing:['brand']}); expect(mailtoDraft('a@example.com','A&B','Hello?')).toContain('subject=A%26B'); expect(() => mailtoDraft('a@example.com','hi\nBcc: x','body')).toThrow(); expect(() => mailtoDraft('a@example.com?bcc=x','Hi','body')).toThrow(); });
});
it('applies optional discount before tax with exact allocation across mixed rates', () => {
 const rows=[{name:'A',price:'100',quantity:1,rate:'18'},{name:'B',price:'100',quantity:1,rate:'5'}];
 const totals=invoiceTotals(rows,'excluded','igst','20');
 expect(totals.discount).toBe(2000);expect(totals.base).toBe(18000);expect(totals.tax).toBe(2070);expect(totals.total).toBe(20070);
 expect(invoiceTotals([item('118')],'included','igst','11.80').total).toBe(10620);
 expect(invoiceTotals([item('118')],'included','igst','11.80').tax).toBe(1620);
 expect(() => invoiceTotals(rows,'none','igst','201')).toThrow(/Discount/);
 expect(invoiceTotals(rows,'none','igst','200').total).toBe(0);
});
