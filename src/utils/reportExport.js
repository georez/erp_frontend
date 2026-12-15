import dayjs from 'dayjs';
import { formatReportAmount, formatReportStatementAmount } from './decimals.js';
import { readErrorMessage } from './fetchJson.js';

/*
 * A report as its screen shows it, printed or saved as an Excel file: the columns in view in their order, the rows the
 * screen has (after its filters and sort) and its total row. The backend checks the permission (each report's print
 * and Excel are permissions of their own) and writes the Excel file (ReportExcel); printing is done here, in a window
 * of its own.
 *
 * An export: { subtitle, columns: [{ label, kind }], rows: [[value, ...]], totals: [value, ...] | null }, kinds as the
 * backend's ReportExport: text, number, amount, statement-amount (a financial statement's: a negative one in
 * parentheses), date, datetime, boolean.
 */

/** A report column's kind (ReportExport) from its metadata: its input type, and amounts by their format. */
export function columnKind(backendColumn) {
  switch (backendColumn.inputType) {
    case 'number':
      return backendColumn.format === 'amount' ? 'amount' : 'number';
    case 'date':
      return 'date';
    case 'datetime-local':
      return 'datetime';
    default:
      return backendColumn.valueEditorType === 'checkbox' ? 'boolean' : 'text';
  }
}

/** An account tree's name as printed and written to Excel: moved in by its depth, as the page shows it. */
export const indented = (name, depth) => `${'\u2003'.repeat(depth * 2)}${name ?? ''}`;

/** An amount the page leaves empty when it's zero, so the real ones stand out: none then. */
export const nonZero = (value) => (value == null || Number(value) === 0 ? null : value);

/** A row's values in the columns' order ([{ field }]); a missing one is null. */
export const rowValues = (row, columns) => columns.map((column) => row?.[column.field] ?? null);

/** The search of a link param's records (AutoCompleteFormAdapter's), to name the one chosen. */
const linkedRecordUrl = (linkEntity, id) => `/api/schemacrud/search/entity/${linkEntity}?${new URLSearchParams({ id })}`;

/** A param's value as the subtitle words it; a link's record by its name (fetchJson loads it). */
async function paramText(field, value, fetchJson) {
  switch (field.validationType) {
    case 'boolean':
      return value === true || value === 'true' ? 'نعم' : 'لا';
    case 'date':
      return dayjs(value).format('DD/MM/YYYY');
    case 'datetime':
      return dayjs(value).format('DD/MM/YYYY HH:mm');
    case 'link': {
      try {
        const [record] = await fetchJson(linkedRecordUrl(field.linkEntity, value));
        return record ? `${record.name} (${record.id})` : String(value);
      } catch {
        return String(value);
      }
    }
    default:
      return String(value);
  }
}

/**
 * What the rows are of, for the export's subtitle: each param given, as "label: value", joined by " · "; null for
 * none.
 *
 * @param paramFields the report's params (its metadata's, as FormFields takes them)
 * @param values      the params the rows were run with, by name
 */
export async function describeParams(paramFields, values, fetchJson) {
  const parts = [];
  for (const field of paramFields) {
    const value = values?.[field.fieldName];
    if (value === undefined || value === null || value === '') {
      continue;
    }
    if (field.validationType === 'boolean' && !(value === true || value === 'true')) {
      continue;
    }
    parts.push(`${field.displayName}: ${await paramText(field, value, fetchJson)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** The file name a response's Content-Disposition gives (its UTF-8 filename* first), else the fallback. */
export function attachmentName(contentDisposition, fallback) {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(contentDisposition ?? '');
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      // A name the browser can't decode: the fallback
    }
  }
  const plain = /filename="([^"]+)"/i.exec(contentDisposition ?? '');
  return plain ? plain[1] : fallback;
}

/**
 * Asks the backend for the report's Excel file and saves it (the browser's download). Throws an Error with the
 * message to show when it's refused.
 */
export async function downloadExcel(csrfFetch, reportName, title, exported) {
  const response = await csrfFetch(`/api/report/${encodeURIComponent(reportName)}/excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(exported),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = attachmentName(response.headers.get('Content-Disposition'), `${title}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // After the browser has started the download
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** A value as printed, by its column's kind. */
export function printedValue(value, kind) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  switch (kind) {
    case 'amount':
      return formatReportAmount(value);
    case 'statement-amount':
      return formatReportStatementAmount(value);
    case 'date':
      return dayjs(value).isValid() ? dayjs(value).format('DD/MM/YYYY') : String(value);
    case 'datetime':
      return dayjs(value).isValid() ? dayjs(value).format('DD/MM/YYYY HH:mm') : String(value);
    case 'boolean':
      return value === true || value === 'true' ? 'نعم' : 'لا';
    default:
      return String(value);
  }
}

const NUMERIC_KINDS = new Set(['amount', 'statement-amount', 'number']);

/** The text as a CSS string's content, between double quotes; "<" escaped too, so it can't end the <style> element. */
const cssString = (text) => String(text).replace(/[\\"]/g, '\\$&').replace(/</g, '\\3c ').replace(/[\r\n]+/g, ' ');

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

/** A row's cells as HTML, numbers left to right. */
function rowHtml(values, columns, cell) {
  return `<tr>${values.map((value, index) => {
    const kind = columns[index].kind;
    const numeric = NUMERIC_KINDS.has(kind) || kind === 'date' || kind === 'datetime';
    return `<${cell}${numeric ? ' class="n"' : ''}>${escapeHtml(printedValue(value, kind))}</${cell}>`;
  }).join('')}</tr>`;
}

/**
 * The report's printout as a page of its own (A4 across, the column titles repeated on every page): the company's
 * name, the title, what the rows are of, when it was printed, the rows and the total row.
 *
 * @param companyName from the settings; none when they couldn't be read
 */
export function printHtml(title, exported, companyName) {
  const { subtitle, columns, rows, totals } = exported;
  const printedAt = dayjs().format('DD/MM/YYYY HH:mm');
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm;
    @bottom-center { content: "${cssString(title)} - صفحة " counter(page) " من " counter(pages);
      font-size: 8pt; color: #555; } }
  body { font-family: Tahoma, Arial, sans-serif; font-size: 9pt; color: #111; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 3mm;
    border-bottom: 1px solid #999; padding-bottom: 2mm; }
  h1 { font-size: 14pt; margin: 0; }
  .company { font-weight: bold; font-size: 11pt; }
  .meta { color: #444; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { border: 1px solid #bbb; padding: 1mm 1.5mm; text-align: start; vertical-align: top; }
  th { background: #eee; }
  td.n, th.n { direction: ltr; text-align: end; white-space: nowrap; }
  tfoot td { font-weight: bold; background: #f4f4f4; }
  .toolbar { margin: 4mm 0; }
  @media print { .toolbar { display: none; } }
</style>
</head>
<body>
<div class="toolbar"><button type="button" onclick="window.print()">طباعة</button></div>
<header>
  <div>
    ${companyName ? `<div class="company">${escapeHtml(companyName)}</div>` : ''}
    <h1>${escapeHtml(title)}</h1>
    ${subtitle ? `<div class="meta">${escapeHtml(subtitle)}</div>` : ''}
  </div>
  <div class="meta">طُبع في <bdi dir="ltr">${printedAt}</bdi> · عدد الصفوف <bdi dir="ltr">${rows.length}</bdi></div>
</header>
<table>
  <thead><tr>${columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map((values) => rowHtml(values, columns, 'td')).join('')}</tbody>
  ${totals ? `<tfoot>${rowHtml(totals, columns, 'td')}</tfoot>` : ''}
</table>
</body>
</html>`;
}
