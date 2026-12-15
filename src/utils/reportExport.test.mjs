// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  attachmentName, columnKind, describeParams, indented, nonZero, printedValue, printHtml, rowValues,
} from './reportExport.js';

test('a column is printed and written to Excel by its type and format', () => {
  assert.equal(columnKind({ inputType: 'number', format: 'amount' }), 'amount');
  assert.equal(columnKind({ inputType: 'number' }), 'number');
  assert.equal(columnKind({ inputType: 'date' }), 'date');
  assert.equal(columnKind({ inputType: 'datetime-local' }), 'datetime');
  assert.equal(columnKind({ valueEditorType: 'checkbox' }), 'boolean');
  assert.equal(columnKind({}), 'text');
});

test('a row gives its values in the columns order, none for a missing one', () => {
  assert.deepEqual(rowValues({ a: 1, b: 'x' }, [{ field: 'b' }, { field: 'c' }, { field: 'a' }]), ['x', null, 1]);
});

test('a tree name moves in by its depth and a zero amount is left empty', () => {
  assert.equal(indented('الأصول', 0), 'الأصول');
  assert.equal(indented('النقدية', 2), `${'\u2003'.repeat(4)}النقدية`);
  assert.equal(nonZero('0.00'), null);
  assert.equal(nonZero(null), null);
  assert.equal(nonZero('-5'), '-5');
});

test('values are printed as the app shows them', () => {
  assert.equal(printedValue('1234.5000000', 'amount'), '1,234.50');
  assert.equal(printedValue('1652.9135', 'amount'), '1,652.91');
  assert.equal(printedValue('-1250.5', 'statement-amount'), '(1,250.50)', 'as the financial statement shows it');
  assert.equal(printedValue('2026-12-01', 'date'), '01/12/2026');
  assert.equal(printedValue('2026-12-01T13:45:10', 'datetime'), '01/12/2026 13:45');
  assert.equal(printedValue(true, 'boolean'), 'نعم');
  assert.equal(printedValue(false, 'boolean'), 'لا');
  assert.equal(printedValue(null, 'text'), '');
  assert.equal(printedValue(12, 'number'), '12');
});

test('the params given are described by their labels, a link by its record name', async () => {
  const fields = [
    { fieldName: 'p_customer_id', displayName: 'العميل', validationType: 'link', linkEntity: 'customers' },
    { fieldName: 'p_from_date', displayName: 'من تاريخ', validationType: 'date' },
    { fieldName: 'p_to_date', displayName: 'حتى تاريخ', validationType: 'date' },
    { fieldName: 'p_posted', displayName: 'المرحلة فقط', validationType: 'boolean' },
  ];
  const fetched = [];
  const fetchJson = async (url) => {
    fetched.push(url);
    return [{ id: 7, name: 'صيدلية النور' }];
  };
  assert.equal(await describeParams(fields, { p_customer_id: '7', p_from_date: '2026-12-01', p_posted: false },
    fetchJson), 'العميل: صيدلية النور (7) · من تاريخ: 01/12/2026');
  assert.deepEqual(fetched, ['/api/schemacrud/search/entity/customers?id=7']);
  assert.equal(await describeParams(fields, {}, fetchJson), null);
});

test("a download is named by its UTF-8 file name, else the plain one, else the fallback", () => {
  assert.equal(attachmentName("attachment; filename=\"=?UTF-8?Q?x?=\"; filename*=UTF-8''%D8%AA%D9%82%D8%B1%D9%8A%D8%B1.xlsx",
    'x.xlsx'), 'تقرير.xlsx');
  assert.equal(attachmentName('attachment; filename="report.xlsx"', 'x.xlsx'), 'report.xlsx');
  assert.equal(attachmentName(null, 'x.xlsx'), 'x.xlsx');
});

test('the printout escapes its texts and puts the total row in the table foot', () => {
  const html = printHtml('تقرير <المبيعات>', {
    subtitle: 'العميل: "أ" & ب',
    columns: [{ label: 'الصنف', kind: 'text' }, { label: 'القيمة', kind: 'amount' }],
    rows: [['<b>', '10']],
    totals: ['الإجمالي', '10'],
  }, 'شركة الاختبار');
  assert.ok(html.includes('<h1>تقرير &lt;المبيعات&gt;</h1>'));
  assert.ok(html.includes('العميل: &quot;أ&quot; &amp; ب'));
  assert.ok(html.includes('<td>&lt;b&gt;</td><td class="n">10.00</td>'));
  assert.ok(html.includes('<tfoot><tr><td>الإجمالي</td><td class="n">10.00</td></tr></tfoot>'));
  assert.ok(html.includes('content: "تقرير \\3c المبيعات>'), 'the CSS string can\'t end the style element');
  assert.ok(html.includes('شركة الاختبار'));
});
