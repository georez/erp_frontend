import { Big } from 'bigdecimal.js';

/*
 * The income statement per warehouse (components/reports/financialStatement/WarehouseIncomeStatement.jsx): its report
 * (warehouseIncomeStatementReport) gives one row per statement line and column, a column being a warehouse or the
 * general lines (warehouse_id null). This module sets the columns side by side and adds them up into a total.
 */

/** The general lines' column: those that name no warehouse. */
export const GENERAL = 'general';
/** The total column: every column added up. */
export const TOTAL = 'total';

/** A row's column key: its warehouse's id, or GENERAL. */
const columnKeyOf = (row) => (row.warehouse_id == null ? GENERAL : String(row.warehouse_id));

/** A statement line's key: its section and its place in the tree. */
const lineKeyOf = (row) => `${row.section}/${row.sort_path}`;

/**
 * The statement as a table.
 *
 * @param {Array<object>} rows the report's rows, in its order (section, sort_path, warehouse_id)
 * @returns {{columns: Array<{key: string, label: string}>, lines: Array<object>}}
 *   columns: the warehouses by name, then the general lines, then the total when there's more than one column;
 *   lines: each statement line once, in the report's order, with its amounts by column key (a heading's are null; a
 *   line has none in a column where it has no amounts), the total included
 */
export function statementTable(rows) {
  const columnLabels = new Map();
  const lines = new Map();
  for (const row of rows) {
    const columnKey = columnKeyOf(row);
    columnLabels.set(columnKey, row.warehouse_name);
    const lineKey = lineKeyOf(row);
    if (!lines.has(lineKey)) {
      lines.set(lineKey, {
        key: lineKey, section: row.section, lineKind: row.line_kind, accountId: row.account_id, label: row.label,
        level: Number(row.level), isParent: row.is_parent === true, amounts: {},
      });
    }
    lines.get(lineKey).amounts[columnKey] = row.amount;
  }

  const warehouses = [...columnLabels.entries()]
    .filter(([key]) => key !== GENERAL)
    .map(([key, label]) => ({ key, label }))
    .sort((first, second) => first.label.localeCompare(second.label, 'ar'));
  const columns = columnLabels.has(GENERAL)
    ? [...warehouses, { key: GENERAL, label: columnLabels.get(GENERAL) }] : warehouses;
  const withTotal = columns.length > 1;

  const tableLines = [...lines.values()].map((line) => (withTotal
    ? { ...line, amounts: { ...line.amounts, [TOTAL]: totalOf(line.amounts) } } : line));
  return { columns: withTotal ? [...columns, { key: TOTAL, label: 'الإجمالي' }] : columns, lines: tableLines };
}

/** The amounts added up exactly, as decimal text; null when there are none (a heading). */
function totalOf(amounts) {
  const values = Object.values(amounts).filter((amount) => amount != null);
  if (values.length === 0) {
    return null;
  }
  return values.reduce((sum, amount) => sum.add(Big(String(amount))), Big('0')).stripTrailingZeros().toPlainString();
}
