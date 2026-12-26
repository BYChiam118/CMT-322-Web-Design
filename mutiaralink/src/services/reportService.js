const PDFDocument = require('pdfkit');
const repo = require('../repositories/feedback');
const { toCsv } = require('../utils/csv');
const { today } = require('../utils/dates');

async function summary(db) {
  const byStatus = await repo.countBy(db, 'status');
  return {
    total: byStatus.reduce((sum, row) => sum + row.count, 0),
    byStatus,
    byCategory: await repo.countBy(db, 'category'),
    byArea: await repo.countBy(db, 'area')
  };
}

// Exports leave out contact details and free text about the person
async function csv(db) {
  const rows = await repo.list(db);
  return toCsv([
    ['Ticket', 'Submitted', 'Category', 'Area', 'Location', 'Status', 'Assigned to'],
    ...rows.map(f => [f.ticketId, f.dateSubmitted, f.category, f.area || 'Not sure', f.location, f.status, f.assigneeName || ''])
  ]);
}

async function pdf(db, stream) {
  const data = await summary(db);
  const rows = await repo.list(db);
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  doc.pipe(stream);
  doc.fontSize(18).text('MutiaraLink feedback report');
  doc.fontSize(10).text(`Generated ${today()}. Total tickets: ${data.total}`);
  for (const [title, list] of [['By status', data.byStatus], ['By category', data.byCategory], ['By area', data.byArea]]) {
    doc.moveDown().fontSize(13).text(title).fontSize(10);
    list.forEach(row => doc.text(`${row.label}: ${row.count}`));
  }
  doc.moveDown().fontSize(13).text('Tickets').fontSize(9).moveDown(0.5);
  rows.forEach(f => doc.text(`${f.ticketId}  |  ${f.dateSubmitted}  |  ${f.category}  |  ${f.area || 'Not sure'}  |  ${f.status}`));
  doc.end();
}

module.exports = { summary, csv, pdf };
