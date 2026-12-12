import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERAL, statementTable, TOTAL } from './warehouseIncomeStatement.js';

const row = (section, sortPath, kind, label, warehouseId, warehouseName, amount) => ({
  section, sort_path: sortPath, line_kind: kind, account_id: kind === 'account' ? 21 : null, label, level: 0,
  is_parent: false, warehouse_id: warehouseId, warehouse_name: warehouseName, amount,
});

// Two warehouses (ids 7 and 3) and the general lines, in the report's order: by section, then warehouse id, general last
const ROWS = [
  row(1, '1/21', 'account', 'ايرادات البيع', 3, 'مخزن ب', '3000.0000000'),
  row(1, '1/21', 'account', 'ايرادات البيع', 7, 'المخزن الرئيسي', '5000.0000000'),
  row(8, '', 'heading', 'المصروفات', 3, 'مخزن ب', null),
  row(8, '', 'heading', 'المصروفات', 7, 'المخزن الرئيسي', null),
  row(8, '', 'heading', 'المصروفات', null, 'عام (بدون مخزن)', null),
  row(11, '', 'result', 'صافي الربح (الخسارة)', 3, 'مخزن ب', '1700'),
  row(11, '', 'result', 'صافي الربح (الخسارة)', 7, 'المخزن الرئيسي', '3100.5'),
  row(11, '', 'result', 'صافي الربح (الخسارة)', null, 'عام (بدون مخزن)', '-700'),
];

test('the warehouses come by name, then the general lines, then the total', () => {
  const { columns } = statementTable(ROWS);
  assert.deepEqual(columns, [
    { key: '7', label: 'المخزن الرئيسي' },
    { key: '3', label: 'مخزن ب' },
    { key: GENERAL, label: 'عام (بدون مخزن)' },
    { key: TOTAL, label: 'الإجمالي' },
  ]);
});

test('each line comes once, its amounts by column, the total added up exactly', () => {
  const { lines } = statementTable(ROWS);
  assert.deepEqual(lines.map((line) => line.label), ['ايرادات البيع', 'المصروفات', 'صافي الربح (الخسارة)']);
  assert.deepEqual(lines[0].amounts, { 3: '3000.0000000', 7: '5000.0000000', [TOTAL]: '8000' },
    'no amount in the general column: the line has none there');
  assert.equal(lines[1].amounts[TOTAL], null, "a heading's total is empty");
  assert.equal(lines[2].amounts[TOTAL], '4100.5');
});

test('one column has no total of its own', () => {
  const { columns, lines } = statementTable(ROWS.filter((candidate) => candidate.warehouse_id === 3));
  assert.deepEqual(columns, [{ key: '3', label: 'مخزن ب' }]);
  assert.equal(lines[2].amounts[TOTAL], undefined);
});

test('no rows, no columns', () => {
  assert.deepEqual(statementTable([]), { columns: [], lines: [] });
});
