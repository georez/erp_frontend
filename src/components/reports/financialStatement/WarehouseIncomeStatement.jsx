'use client';

import { useMemo } from 'react';
import { Box, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { formatReportStatementAmount } from '@/utils/decimals';
import { openLinkOnPlainClick, useOpenLink } from '@/utils/useOpenLink';
import { parseJsonObject } from '@/utils/reportutils';
import { indented } from '@/utils/reportExport';
import { statementTable } from '@/utils/warehouseIncomeStatement';
import ReportPageFrame from '../ReportPageFrame';
import { reportPageUrl, useReportPage, yearToDate } from '../useReportPage';
import { Amount, AMOUNT_CELL, HEADER_CELL } from '../virtualTable';
import { LINE_STYLES } from './FinancialStatement';

const TITLE = 'قائمة الدخل حسب المخزن';

/**
 * The income statement per warehouse (قائمة الدخل حسب المخزن): the income statement's lines, with a column for each
 * warehouse whose income and expenses the period has, one for the general lines (those that name no warehouse: shared
 * costs such as salaries, or a payment that should have named one and didn't), and their total. One warehouse, or the
 * general lines alone, may be chosen instead. A stock document's lines count for its warehouse; a payment's, receipt's
 * or manual entry's for the warehouse it names.
 *
 * An account's name opens its statement for the period (of all warehouses). The rows come from
 * warehouseIncomeStatementReport, one per line and column (utils/warehouseIncomeStatement.js sets them side by side);
 * the page's state is in its URL (useReportPage). All props come from the dashboard URL's search parameters, so they
 * are strings.
 */
export default function WarehouseIncomeStatement({ formId, formTitle, execute, requestTime, params }) {
  const openLink = useOpenLink();
  const report = useReportPage({
    reportName: 'warehouseIncomeStatementReport',
    page: 'warehouse-income-statement',
    formId,
    formTitle: formTitle || TITLE,
    params,
    execute,
    requestTime,
    initialParams: { ...yearToDate(), p_warehouse_id: null, p_general_only: null },
  });
  const { rows } = report;
  const { columns, lines } = useMemo(() => statementTable(rows), [rows]);

  /** An account's statement for the statement's period. Titled without its name, as in the trial balance. */
  const accountStatement = (line) => {
    const title = 'كشف حساب';
    const runParams = parseJsonObject(params, {});
    const url = reportPageUrl('account-statement', title, {
      p_account_id: line.accountId, p_from_date: runParams.p_from_date, p_to_date: runParams.p_to_date,
    });
    return { url, title };
  };

  /** Its lines as the page shows them, each indented by its level, a column of amounts per warehouse. */
  const exportRows = () => ({
    columns: [{ label: 'البند', kind: 'text' }, ...columns.map((column) => ({ label: column.label, kind: 'statement-amount' }))],
    rows: lines.map((line) => [indented(line.label, line.level),
      ...columns.map((column) => line.amounts[column.key] ?? null)]),
    totals: null,
  });

  return <ReportPageFrame report={report} emptyText="لا توجد إيرادات ولا مصروفات مرحلة في هذه الفترة."
    exportRows={exportRows}>
    <Box sx={{ height: '100%', overflow: 'auto', p: 1 }}>
      <Table size="small" stickyHeader sx={{ width: 'auto', minWidth: 480 }}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ ...HEADER_CELL, minWidth: 240 }}>البند</TableCell>
            {columns.map((column) => <TableCell key={column.key} sx={{ ...HEADER_CELL, minWidth: 140 }}>
              {column.label}
            </TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {lines.map((line) => {
            const lineStyle = LINE_STYLES[line.lineKind] ?? {};
            const weight = line.isParent ? { fontWeight: 600 } : {};
            const link = line.accountId != null ? accountStatement(line) : null;
            return <TableRow key={line.key}>
              <TableCell sx={{ ...lineStyle, ...weight, paddingInlineStart: 2 + 3 * line.level }}>
                {link
                  ? <a href={link.url} target="_blank" rel="noopener noreferrer" title={`كشف حساب ${line.label}`}
                    onClick={(event) => openLinkOnPlainClick(event, openLink, link.url, link.title)}>{line.label}</a>
                  : line.label}
              </TableCell>
              {columns.map((column) => <TableCell key={column.key} sx={{ ...lineStyle, ...weight, ...AMOUNT_CELL }}>
                <Amount>{formatReportStatementAmount(line.amounts[column.key] ?? null)}</Amount>
              </TableCell>)}
            </TableRow>;
          })}
        </TableBody>
      </Table>
    </Box>
  </ReportPageFrame>;
}
