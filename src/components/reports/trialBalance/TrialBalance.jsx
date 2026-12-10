'use client';

import { useMemo } from 'react';
import { useOpenLink } from '@/utils/useOpenLink';
import { parseJsonObject, totalsRow } from '@/utils/reportutils';
import { AccountTreeControls } from '../accountTree/AccountTree';
import { useAccountTree } from '../accountTree/useAccountTree';
import ReportPageFrame from '../ReportPageFrame';
import { indented, nonZero } from '@/utils/reportExport';
import { monthToDate, reportPageUrl, useReportPage } from '../useReportPage';
import TrialBalanceTable, { AMOUNT_COLUMNS, AMOUNT_GROUPS } from './TrialBalanceTable';

// The printout's and Excel file's columns: each amount named with its group
const EXPORT_COLUMNS = [
  { label: 'رقم', kind: 'text' },
  { label: 'الحساب', kind: 'text' },
  ...AMOUNT_GROUPS.flatMap((group) => [
    { label: `${group.label} مدين`, kind: 'amount' }, { label: `${group.label} دائن`, kind: 'amount' },
  ]),
];

/**
 * Trial balance: the accounts' opening balances, the period's debits and credits and the closing balances, as a tree
 * of accounts that can be expanded and collapsed, with the total of the leaf accounts under it. An account's name
 * opens its statement for the same period.
 *
 * The rows come from the report trialBalanceReport; the page's state is in its URL (useReportPage). All props come
 * from the dashboard URL's search parameters, so they are strings.
 */
export default function TrialBalance({ formId, formTitle, execute, requestTime, params }) {
  const openLink = useOpenLink();

  const report = useReportPage({
    reportName: 'trialBalanceReport',
    page: 'trial-balance',
    formId,
    // Not a default parameter: the page on its own (no formTitle in its URL) passes ''
    formTitle: formTitle || 'ميزان المراجعة',
    params,
    execute,
    requestTime,
    initialParams: monthToDate(),
  });
  const { metadata, rows } = report;
  const tree = useAccountTree(rows);
  const total = useMemo(() => (metadata?.totals && rows.length > 0 ? totalsRow(rows, metadata.totals) : null),
    [metadata, rows]);

  /**
   * An account's statement for the period the trial balance was run for. Titled without the account's name: the window
   * keeps its title, so a renamed account would leave the old name there (the statement shows the current one).
   */
  const statementLink = (row) => {
    const period = parseJsonObject(params, {});
    const title = 'كشف حساب';
    const url = reportPageUrl('account-statement', title, {
      p_account_id: row.account_id, p_from_date: period.p_from_date, p_to_date: period.p_to_date,
    });
    return { url, title };
  };

  /** The accounts as the tree shows them (those of collapsed ones left out), and the total. */
  const exportRows = () => ({
    columns: EXPORT_COLUMNS,
    rows: tree.items.map(({ row, depth }) => [row.account_id, indented(row.account_name, depth),
      ...AMOUNT_COLUMNS.map((column) => nonZero(row[column]))]),
    totals: total ? [null, total.account_name, ...AMOUNT_COLUMNS.map((column) => total[column])] : null,
  });

  return <ReportPageFrame report={report} controls={<AccountTreeControls tree={tree} />} exportRows={exportRows}
    emptyText="لا توجد قيود مرحلة حتى نهاية الفترة.">
    <TrialBalanceTable items={tree.items} total={total} onToggle={tree.toggle} statementLink={statementLink}
      openLink={openLink} />
  </ReportPageFrame>;
}
