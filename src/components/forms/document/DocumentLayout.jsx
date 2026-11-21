'use client';

import { Alert, Box } from '@mui/material';

/** A document form's window: the header, the alerts, the entry rows and grids, the actions, top to bottom. */
export function DocumentWindow({ children }) {
  return <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', p: 1, gap: 1, boxSizing: 'border-box' }}>
    {children}
  </Box>;
}

/**
 * Two columns side by side, sharing the height left (e.g. a step's batches and their serials): each child is a column
 * of its own rows and grids. A child left empty (nothing to show there) leaves the whole width to the other.
 */
export function SideBySide({ children }) {
  return <Box sx={{
    flex: 1, minHeight: 0, display: 'flex', gap: 1,
    '& > *': { flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 },
    '& > :empty': { display: 'none' },
  }}>
    {children}
  </Box>;
}

/**
 * The form's messages: why the document or the comboboxes' options couldn't be loaded, and what a new document's
 * header lacks for its first line. Why a request failed is a toast (useDocument).
 */
export function DocumentAlerts({ loadError, optionsError, headerWarning }) {
  return <>
    {loadError && <Alert severity="error">{loadError.message}</Alert>}
    {optionsError && <Alert severity="error">{optionsError.message}</Alert>}
    {headerWarning && <Alert severity="warning">{headerWarning}</Alert>}
  </>;
}

/** What the grid says while the document is new: the header comes first, then its first line creates the draft. */
export const NEW_DOCUMENT_HINT = 'أكمل رأس المستند، ثم أدخل السطر الأول بـ OK؛ عندها يُحفظ المستند مسودة';
