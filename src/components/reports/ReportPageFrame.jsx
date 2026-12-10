'use client';

import { Alert, Box, Button, CircularProgress, Stack, Typography } from '@mui/material';
import FormFields from '@/components/forms/FormFields';
import { fetchJson } from '@/utils/fetchJson';
import { describeParams } from '@/utils/reportExport';
import ReportExportButtons from './ReportExportButtons';

/**
 * The frame of a report page (useReportPage): the params and Run in a row with the page's own controls, the errors,
 * and the page's content filling the rest. Before the first run, and for a run without rows, a line of text instead.
 *
 * @param {object} props.report  what useReportPage returns
 * @param {React.ReactNode} [props.controls]  the page's own controls, at the row's far end
 * @param {string} props.emptyText  shown after a run without rows
 * @param {Function} [props.exportRows]  () => what the page shows, to print or save as Excel: { columns: [{ label,
 *   kind }], rows: [[value, ...]], totals: [value, ...] | null } (reportExport.js); the buttons are offered with it
 * @param {boolean} [props.exportDisabled]  what's shown can't be exported (a summary without a table)
 * @param {React.ReactNode} props.children  the result
 */
export default function ReportPageFrame({ report, controls, emptyText, exportRows, exportDisabled = false, children }) {
  const {
    reportName, runParams, metadata, loadError, paramForm, rows, hasRun, loading, runError, clearRunError, handleRun,
  } = report;

  /** The export of what the page shows, with what its rows are of. */
  const getExport = async () => ({
    subtitle: await describeParams(paramForm.paramFields, runParams, fetchJson),
    ...exportRows(),
  });

  let content;
  if (!hasRun && !loading) {
    content = <Typography color="text.secondary" sx={{ p: 2 }}>اختر المعايير ثم اضغط تنفيذ.</Typography>;
  } else if (hasRun && rows.length === 0 && !loading) {
    content = <Typography color="text.secondary" sx={{ p: 2 }}>{emptyText}</Typography>;
  } else {
    content = children;
  }

  return <Box sx={{ width: '100%', height: '100%', minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column',
    overflow: 'hidden', p: 1, gap: 1, boxSizing: 'border-box' }}>
    {/* A link field (e.g. the account) wide enough for a record's name; a choices field as wide as its text, in the
        row with the others rather than a line of its own */}
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexShrink: 0, flexWrap: 'wrap', alignItems: 'flex-start',
      '& .MuiAutocomplete-root': { minWidth: 400, maxWidth: '100%' },
      '& > .MuiFormControl-fullWidth:has(.MuiSelect-select)': { width: 'auto', minWidth: 330 } }}>
      {metadata && <FormFields formFields={paramForm.paramFields} formValues={paramForm.paramValues}
        setFormValues={paramForm.setParamValues} isValid={paramForm.paramValidity}
        setIsValid={paramForm.setParamValidity} tryToSubmit={paramForm.showParamErrors} />}
      <Button variant="contained" onClick={handleRun} disabled={loading || !metadata} sx={{ minWidth: 88, mt: 1 }}>
        {loading ? <CircularProgress size={18} color="inherit" /> : 'تنفيذ'}
      </Button>
      <Box sx={{ flex: 1 }} />
      {controls}
      {exportRows && <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
        <ReportExportButtons reportName={reportName} title={metadata?.title ?? ''} getExport={getExport}
          disabled={exportDisabled || !hasRun || loading || !metadata || rows.length === 0} />
      </Stack>}
    </Stack>

    {loadError && <Alert severity="error" sx={{ flexShrink: 0 }}>{loadError}</Alert>}
    {runError && <Alert severity="error" onClose={clearRunError} sx={{ flexShrink: 0 }}>{runError}</Alert>}

    <Box sx={{ flex: 1, minHeight: 0, border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
      {content}
    </Box>
  </Box>;
}
