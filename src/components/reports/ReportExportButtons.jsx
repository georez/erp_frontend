'use client';

import PrintIcon from '@mui/icons-material/Print';
import TableViewIcon from '@mui/icons-material/TableView';
import { Button, CircularProgress } from '@mui/material';
import { useContext, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useToast } from '@/components/ui/Toasts';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { usePermissions } from '@/utils/usePermissions';
import { downloadExcel, printHtml } from '@/utils/reportExport';

/** The permissions to print a report and to save it as an Excel file: one each per report (permissions.json). */
export const printPermission = (reportName) => `POST /api/report/${reportName}/print`;
export const excelPermission = (reportName) => `POST /api/report/${reportName}/excel`;

/**
 * A report's print and Excel buttons, each shown to a user with its permission, for what the screen shows.
 *
 * @param reportName the report (its permissions)
 * @param title      the report's title: the printout's and the file's
 * @param getExport  async () => the export (reportExport.js) of what the screen shows now
 * @param disabled   nothing to export yet (no run, or a run going)
 */
export default function ReportExportButtons({ reportName, title, getExport, disabled }) {
  const { csrfFetch } = useContext(AuthContext);
  const permissions = usePermissions();
  const showToast = useToast();
  const [busy, setBusy] = useState(null);
  const mayPrint = permissions.has(printPermission(reportName));
  const mayExcel = permissions.has(excelPermission(reportName));

  const fail = (error) => showToast(title, error?.message ?? 'تعذر الاتصال بالخادم. حاول مرة أخرى.');

  /**
   * Opens the printout's window at once, while the click still lets the browser open one, then fills it once the
   * backend has allowed (and logged) the printing; the window prints itself.
   */
  const print = async () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      fail(new Error('سمح للموقع بفتح النوافذ المنبثقة لطباعة التقرير'));
      return;
    }
    printWindow.document.write('<p dir="rtl" style="font-family: Tahoma, sans-serif">جاري تجهيز الطباعة…</p>');
    setBusy('print');
    try {
      const response = await csrfFetch(`/api/report/${encodeURIComponent(reportName)}/print`, { method: 'POST' });
      if (!response.ok) {
        throw new Error(await readErrorMessage(response));
      }
      const [exported, settings] = await Promise.all([getExport(),
        // The company's name heads the printout; a user who may not read the settings prints without it
        fetchJson('/api/settings').catch(() => null)]);
      printWindow.document.open();
      printWindow.document.write(printHtml(title, exported, settings?.companyName ?? null));
      printWindow.document.close();
      printWindow.focus();
      printWindow.print();
    } catch (error) {
      printWindow.close();
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const saveExcel = async () => {
    setBusy('excel');
    try {
      await downloadExcel(csrfFetch, reportName, title, await getExport());
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  return <>
    {mayPrint && <Button size="small" variant="outlined" disabled={disabled || busy != null} onClick={print}
      startIcon={busy === 'print' ? <CircularProgress size={16} /> : <PrintIcon />}>
      طباعة
    </Button>}
    {mayExcel && <Button size="small" variant="outlined" disabled={disabled || busy != null} onClick={saveExcel}
      startIcon={busy === 'excel' ? <CircularProgress size={16} /> : <TableViewIcon />}>
      Excel
    </Button>}
  </>;
}
