import { jsPDF } from 'jspdf';

// Built-in PDF fonts cover Latin text. Browser canvas shapes other scripts using
// installed system fonts, without sending invoice contents to a font service.
const nonLatin = text => /[^\x20-\x7E\n\r]/.test(String(text));
const amount = value => `INR ${(value / 100).toFixed(2)}`;
const PT_TO_MM = 25.4 / 72;
function canvasText(text, size, bold) {
  if (typeof document === 'undefined') throw new Error('This invoice needs browser font rendering. Download it from the app.');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Text rendering is unavailable in this browser. Your invoice remains saved.');
  const scale = 3;
  const font = `${bold ? '600' : '400'} ${size * scale}px system-ui, sans-serif`;
  context.font = font;
  const width = Math.ceil(context.measureText(text).width) + 6;
  canvas.width = Math.max(1, width);
  canvas.height = Math.ceil(size * scale * 1.8);
  context.font = font;
  context.fillStyle = '#263c35';
  context.textBaseline = 'top';
  context.fillText(text, 3, 0);
  return { canvas, width: canvas.width / scale * PT_TO_MM, height: canvas.height / scale * PT_TO_MM };
}

export function buildAdminInvoicePdf(invoice) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const left = 18, right = 192, bottom = 269;
  let y = 20;
  const text = (value, x, baseline, size = 10, bold = false, align = 'left') => {
    const content = String(value ?? '');
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    if (nonLatin(content)) {
      const image = canvasText(content, size, bold);
      pdf.addImage(image.canvas, 'PNG', align === 'right' ? x - image.width : x, baseline - size * PT_TO_MM, image.width, image.height);
    } else pdf.text(content, x, baseline, { align });
  };
  const wrap = (value, width, size = 10, bold = false) => {
    const content = String(value || '');
    pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size);
    if (!nonLatin(content)) return pdf.splitTextToSize(content, width);
    // Wrap by grapheme, preserving conjuncts/emoji when Intl.Segmenter exists.
    const segments = typeof Intl.Segmenter === 'function'
      ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(content)].map(s => s.segment)
      : Array.from(content);
    const lines = []; let current = '';
    for (const segment of segments) {
      if (segment === '\n' || segment === '\r') { lines.push(current); current = ''; continue; }
      if (current && canvasText(current + segment, size, bold).width > width) { lines.push(current); current = segment; }
      else current += segment;
    }
    if (current) lines.push(current);
    return lines;
  };
  const page = () => {
    pdf.addPage(); y = 23;
    pdf.setTextColor(76, 92, 85);
    text(`INVOICE ${invoice.number} | continued`, left, 13, 8);
  };
  const ensure = height => { if (y + height > bottom) page(); };
  const paragraph = (value, size = 10, bold = false) => {
    const lineHeight = Math.max(5.5, size * PT_TO_MM * 1.5);
    for (const row of wrap(value, right - left, size, bold)) {
      ensure(lineHeight); text(row, left, y, size, bold); y += lineHeight;
    }
  };
  const hasTax = invoice.mode !== 'none';
  pdf.setTextColor(28, 38, 43);
  text('INVOICE', left, y, 19, true);
  text(invoice.number, right, y, 10, true, 'right'); y += 9;
  text(`Date: ${invoice.date}`, right, y, 9, false, 'right');
  if (invoice.dueDate) { y += 6; text(`Due date: ${invoice.dueDate}`, right, y, 9, false, 'right'); }
  y += 10;
  const top = y;
  const party = (label, record, x, width) => {
    let py = top;
    const write = (value, size = 9, bold = false) => {
      for (const row of wrap(value, width, size, bold)) {
        if (py > 250) throw new Error('Billing details are too long for the invoice header. Please shorten the address.');
        text(row, x, py, size, bold); py += Math.max(5, size * PT_TO_MM * 1.5);
      }
    };
    write(label, 8, true); py += 2; write(record.name, 12, true);
    write(record.address); write(record.email);
    if (record.gstin) write(`GSTIN: ${record.gstin}`);
    return py;
  };
  const supplierEnd = party('SUPPLIER', invoice.supplier, left, 80);
  const customerEnd = party('BILLED TO', invoice.customer, 112, 80);
  y = Math.max(supplierEnd, customerEnd) + 6;
  if (hasTax && invoice.placeOfSupply) paragraph(`Place of supply: ${invoice.placeOfSupply}`, 9);
  y += 3;
  const columns = hasTax ? [left, 28, 101, 115, 143, 162, right] : [left, 28, 115, 133, 160, right];
  const header = () => {
    ensure(13); pdf.setFillColor(239, 242, 244); pdf.setDrawColor(165, 175, 180);
    pdf.rect(left, y - 5, right - left, 10, 'FD');
    const labels = hasTax ? ['No.', 'Description', 'Qty', 'Rate (INR)', 'GST %', 'Amount (INR)'] : ['No.', 'Description', 'Qty', 'Rate (INR)', 'Amount (INR)'];
    labels.forEach((label, i) => text(label, i < 2 ? columns[i] + 2 : columns[i + 1] - 2, y + 1, 8, true, i < 2 ? 'left' : 'right'));
    columns.slice(1, -1).forEach(x => pdf.line(x, y - 5, x, y + 5)); y += 5;
  };
  header();
  invoice.totals.lines.forEach((item, index) => {
    const rows = [...wrap(item.name, columns[2] - columns[1] - 4, 9), ...(item.sac ? wrap(`HSN/SAC: ${item.sac}`, columns[2] - columns[1] - 4, 8) : [])];
    const capacity = Math.max(1, Math.floor((bottom - y - 8) / 5));
    if (rows.length <= capacity && y + Math.max(11, rows.length * 5 + 4) > bottom) { page(); header(); }
    let offset = 0;
    while (offset < rows.length) {
      if (y + 12 > bottom) { page(); header(); }
      const count = Math.min(rows.length - offset, Math.max(1, Math.floor((bottom - y - 4) / 5)));
      const height = Math.max(11, count * 5 + 4), baseline = y + 6;
      pdf.setDrawColor(165, 175, 180); pdf.rect(left, y, right - left, height);
      columns.slice(1, -1).forEach(x => pdf.line(x, y, x, y + height));
      if (offset === 0) {
        text(index + 1, left + 2, baseline, 9);
        const numeric = hasTax ? [item.quantity, Number(item.price).toFixed(2), item.rate, ((item.originalGross ?? Number(item.price) * Number(item.quantity) * 100) / 100).toFixed(2)] : [item.quantity, Number(item.price).toFixed(2), ((item.originalGross ?? Number(item.price) * Number(item.quantity) * 100) / 100).toFixed(2)];
        numeric.forEach((value, i) => text(value, columns[i + 3] - 2, baseline, 9, false, 'right'));
      }
      rows.slice(offset, offset + count).forEach((row, i) => text(row, columns[1] + 2, baseline + i * 5, 9));
      offset += count; y += height;
    }
  });
  y += 8; ensure(55);
  const totalRow = (label, value, bold = false) => {
    text(label, 105, y, bold ? 12 : 10, bold);
    text(amount(value), right, y, bold ? 12 : 10, bold, 'right'); y += bold ? 10 : 7;
  };
  const subtotal = invoice.totals.subtotal ?? invoice.totals.lines.reduce((sum, line) => sum + Math.round(Number(line.price) * 100) * Number(line.quantity), 0);
  totalRow('Subtotal', subtotal);
  if (invoice.totals.discount > 0) totalRow('Discount', -invoice.totals.discount);
  if (hasTax) {
    if (invoice.mode === 'included') totalRow('Taxable amount', invoice.totals.base);
    if (invoice.taxKind === 'split') { totalRow(invoice.mode === 'included' ? 'CGST (included)' : 'CGST', invoice.totals.cgst); totalRow(invoice.mode === 'included' ? 'SGST (included)' : 'SGST', invoice.totals.sgst); }
    else totalRow(invoice.mode === 'included' ? 'IGST (included)' : 'IGST', invoice.totals.igst);
  }
  pdf.setDrawColor(165, 175, 180); pdf.line(103, y - 4, right, y - 4);
  totalRow('TOTAL', invoice.totals.total, true);
  if (invoice.notes?.trim()) { y += 4; paragraph('Notes', 9, true); paragraph(invoice.notes, 9); }
  const pages = pdf.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    pdf.setPage(p); pdf.setDrawColor(222, 231, 226); pdf.line(left, 279, right, 279);
    pdf.setTextColor(100); text(invoice.number, left, 286, 8); text(`${p} / ${pages}`, right, 286, 8, false, 'right');
  }
  return pdf;
}

export async function downloadAdminInvoice(invoice) {
  if (typeof document !== 'undefined' && document.fonts?.ready) await document.fonts.ready;
  buildAdminInvoicePdf(invoice).save(`${invoice.number.replace(/[^a-z0-9-]/gi, '_')}.pdf`);
}
