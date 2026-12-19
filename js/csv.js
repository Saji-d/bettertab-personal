// User text that could be read as a spreadsheet formula is prefixed as text.
// Check after whitespace and invisible formatting, including a possible BOM.
const FORMULA = /^[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠]|^[\t\r\n]/u;

export function escapeCsvCell(value) {
  let text = value == null ? '' : String(value);
  if (typeof value !== 'number' && FORMULA.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function toCsv(rows) {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n') + (rows.length ? '\r\n' : '');
}
