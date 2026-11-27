import { expect, it } from 'vitest';
import { buildAdminInvoicePdf } from './localAdminPdf';
import { invoiceTotals } from './localAdmin';
it('creates paginated PDF with frozen invoice totals and supplier details', () => { const items=Array.from({length:45},(_,i)=>({name:`Service ${i}`,price:'100',rate:'18',quantity:1})); const pdf=buildAdminInvoicePdf({number:'FO123',date:'2026-11-27',supplier:{name:'Flexi',address:'India',email:'a@example.com'},customer:{name:'Cafe',address:'India'},mode:'excluded',taxKind:'igst',totals:invoiceTotals(items,'excluded'),notes:'Thank you'}); expect(pdf.getNumberOfPages()).toBeGreaterThan(1); const raw=pdf.output(); expect(raw.startsWith('%PDF')).toBe(true); expect(raw).toContain('5310.00'); expect(raw).toContain('FO123'); });

it('keeps included GST total and separate split tax in the PDF', () => {
  const items = [{ name: 'Annual plan', price: '118', rate: '18', quantity: 1 }];
  const pdf = buildAdminInvoicePdf({ number: 'FOLOCAL123', date: '2026-11-27', placeOfSupply: 'Karnataka', supplier: { name: 'FlexiOrder', address: 'Bengaluru' }, customer: { name: 'Cafe', address: 'Bengaluru' }, mode: 'included', taxKind: 'split', totals: invoiceTotals(items, 'included', 'split') });
  const raw = pdf.output();
  expect(raw).toContain('INR 118.00');
  expect(raw).toContain('CGST');
  expect(raw).toContain('SGST');
  expect(raw).toContain('Karnataka');
  expect(pdf.getNumberOfPages()).toBe(1);
});

it('refuses to silently corrupt unsupported text outside a browser renderer', () => {
  expect(() => buildAdminInvoicePdf({ number: 'FOLOCAL123', supplier: { name: 'नमस्ते' } })).toThrow(/browser font rendering/);
});
it('omits unused tax, discount and administrative wording from the customer PDF', () => {
 const pdf=buildAdminInvoicePdf({number:'FO1',date:'2026-11-28',supplier:{name:'Supplier',address:'India'},customer:{name:'Customer',address:'India'},mode:'none',totals:invoiceTotals([{name:'Service',price:'100',quantity:1,rate:'0'}])});
 const raw=pdf.output();expect(raw).toContain('BILLED TO');expect(raw).not.toContain('No GST');expect(raw).not.toContain('GST %');expect(raw).not.toContain('Discount');expect(raw).not.toContain('Locally maintained');expect(raw).not.toContain('Not specified');
});
