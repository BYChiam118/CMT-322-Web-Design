// A cell starting with = + - @ would run as a formula in Excel, so it gets a leading quote.
function cell(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
const toCsv = rows => '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';

module.exports = { toCsv };
