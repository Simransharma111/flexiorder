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
  pdf.setFillColor(21, 72, 55); pdf.rect(0, 0, 210, 4, 'F');
  pdf.setTextColor(21, 72, 55);
  paragraph(invoice.supplier.name, 21, true); y += 3;
  text('INVOICE', left, y, 12, true); text(invoice.number, right, y, 10, true, 'right'); y += 8;
  pdf.setTextColor(61, 74, 69);
  paragraph(invoice.supplier.address, 9); paragraph(invoice.supplier.email, 9);
  if (invoice.supplier.gstin) paragraph(`Supplier GSTIN: ${invoice.supplier.gstin}`, 9);
  y += 4; paragraph(`Issued: ${invoice.date}    Due: ${invoice.dueDate || 'Not specified'}`, 9);
  y += 4; paragraph('BILL TO', 9, true); paragraph(invoice.customer.name, 12, true);
  paragraph(invoice.customer.address, 9); paragraph(invoice.customer.email, 9);
  if (invoice.customer.gstin) paragraph(`Customer GSTIN: ${invoice.customer.gstin}`, 9);
  if (invoice.placeOfSupply) paragraph(`Place of supply: ${invoice.placeOfSupply}`, 9);
  paragraph(`Tax treatment: ${invoice.mode === 'none' ? 'No GST' : `GST ${invoice.mode} in item prices`}`, 9);
  y += 5;
  const header = () => {
    ensure(14); pdf.setFillColor(235, 243, 239); pdf.rect(left, y - 4, right - left, 9, 'F');
    text('DESCRIPTION', left + 2, y + 1, 8, true);
    text('QTY', 112, y + 1, 8, true, 'right'); text('UNIT INR', 142, y + 1, 8, true, 'right');
    text('TOTAL INR', right - 2, y + 1, 8, true, 'right'); y += 12;
  };
  header();
  for (const item of invoice.totals.lines) {
    const rows = wrap(item.name, 84, 10, true);
    const meta = `${item.sac ? `HSN/SAC ${item.sac} | ` : ''}${invoice.mode === 'none' ? 'No GST' : `GST ${item.rate}% | tax ${amount(item.tax)}`}`;
    const metaRows = wrap(meta, 165, 8);
    if (y + Math.min(rows.length * 5 + metaRows.length * 4.5 + 7, 60) > bottom) { page(); header(); }
    text(item.quantity, 112, y, 10, false, 'right');
    text(Number(item.price).toFixed(2), 142, y, 10, false, 'right');
    text((item.total / 100).toFixed(2), right - 2, y, 10, true, 'right');
    for (const row of rows) { if (y + 6 > bottom) { page(); header(); } text(row, left + 2, y, 10, true); y += 5; }
    for (const row of metaRows) { if (y + 6 > bottom) { page(); header(); } text(row, left + 2, y, 8); y += 4.5; }
    y += 3; pdf.setDrawColor(222, 231, 226); pdf.line(left, y, right, y); y += 6;
  }
  ensure(48);
  const totalRow = (label, value, bold = false) => {
    text(label, 103, y, bold ? 12 : 10, bold);
    text(amount(value), right, y, bold ? 12 : 10, bold, 'right'); y += bold ? 10 : 7;
  };
  totalRow('Subtotal (excl. GST)', invoice.totals.base);
  if (invoice.mode !== 'none') {
    if (invoice.taxKind === 'split') { totalRow('CGST', invoice.totals.cgst); totalRow('SGST', invoice.totals.sgst); }
    else totalRow('IGST', invoice.totals.igst);
  }
  totalRow('TOTAL', invoice.totals.total, true);
  if (invoice.notes) { y += 4; paragraph('NOTES', 9, true); paragraph(invoice.notes, 9); }
  y += 4;
  paragraph('Locally maintained administrative record. Payment verification is separate.', 8);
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
