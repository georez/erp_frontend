'use client';

import ViewQuiltIcon from '@mui/icons-material/ViewQuilt';
import {
  Alert, Box, Button, Checkbox, ListItemIcon, ListItemText, Menu, MenuItem, Table, TableBody, TableCell, TableHead,
  TableRow, Typography,
} from '@mui/material';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import useSWR from 'swr';
import FloatingPanel from '@/components/dashboard/FloatingPanel';
import { TextDateTimeField } from '@/components/ui/DateTimeFields';
import { fetchJson } from '@/utils/fetchJson';

/*
 * What a document page's floating panels are made of (the purchase invoice's, ProductPanels, and the sales invoice's,
 * SalesPanels): which of them are on, kept on this computer, and the header's menu that turns them on and off; a panel
 * with its fields and what it loaded; its tables.
 */

// --- which panels are on, kept on this computer ---

// Said when this tab changes a choice: the storage event only tells the other tabs
const CHANGED_EVENT = 'erp-panels-changed';

function subscribe(onChange) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
}

// None on the server and while the page is hydrated: the defaults then
const noStoredText = () => null;

/**
 * Which of a page's panels are on ({ key: true/false }), as last chosen on this computer, and setShown(key, on) to
 * change one.
 *
 * @param storageKey where the page keeps its choice (localStorage)
 * @param shownFrom  (stored text) => { key: true/false }, the defaults for what the text doesn't say
 */
export function useStoredPanels(storageKey, shownFrom) {
  const storedText = useCallback(() => window.localStorage.getItem(storageKey), [storageKey]);
  const text = useSyncExternalStore(subscribe, storedText, noStoredText);
  const shown = useMemo(() => shownFrom(text), [shownFrom, text]);
  const setShown = useCallback((key, on) => {
    const next = { ...shownFrom(storedText()), [key]: on };
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }, [storageKey, shownFrom, storedText]);
  return [shown, setShown];
}

/**
 * The header's button that turns the panels on and off: a menu of the panels the user may see, each with its tick. The
 * menu stays open while ticking.
 *
 * @param panels  the page's panels ({ key, title }), in the menu's order
 * @param allowed (key) => whether the user may see the panel (its permission)
 */
export function PanelsMenu({ panels, shown, setShown, allowed }) {
  const [anchor, setAnchor] = useState(null);
  const mayShow = panels.filter((panel) => allowed(panel.key));
  if (mayShow.length === 0) {
    return null;
  }
  return <>
    <Button size="small" variant="outlined" startIcon={<ViewQuiltIcon />} sx={{ flexShrink: 0 }}
      onClick={(event) => setAnchor(event.currentTarget)}>
      اللوحات
    </Button>
    <Menu anchorEl={anchor} open={anchor != null} onClose={() => setAnchor(null)}>
      {mayShow.map((panel) => <MenuItem key={panel.key} dense onClick={() => setShown(panel.key, !shown[panel.key])}>
        <ListItemIcon><Checkbox size="small" edge="start" checked={shown[panel.key]} tabIndex={-1} disableRipple /></ListItemIcon>
        <ListItemText>{panel.title}</ListItemText>
      </MenuItem>)}
    </Menu>
  </>;
}

// --- a panel's parts ---

// Low rows in the tables' usual text size, black lines between them (as the details panel has them). Numbers and dates
// stay on one line; names (a column marked wrap) wrap, so the table fits its panel
export const CELL = { py: 0.125, px: 0.75, borderBottom: 1, borderColor: 'common.black', whiteSpace: 'nowrap' };
const WRAPPED = { whiteSpace: 'normal', minWidth: 72 };
const HEAD_CELL = { ...CELL, fontWeight: 700, backgroundColor: 'grey.100' };
export const VALUE_CELL = { ...CELL, fontWeight: 600 };

export function PanelMessage({ children }) {
  return <Typography variant="body2" color="text.secondary" sx={{ px: 0.75, py: 0.5 }}>{children}</Typography>;
}

/** A value isolated from the text around it, in the direction of its first letter (as the details panel does). */
export function Value({ children }) {
  return <bdi dir="auto">{children}</bdi>;
}

/**
 * A table of rows (objects with a key) under their columns ({ key, label, wrap? }): a wrap column's text wraps.
 *
 * @param colorOf    (row) => a row's background, or nothing
 * @param onRowClick (row) => a row was clicked: the rows show they can be (none: they can't)
 */
export function RowsTable({ columns, rows, colorOf = () => undefined, onRowClick }) {
  return <Table size="small" stickyHeader>
    <TableHead>
      <TableRow>
        {columns.map((column) => <TableCell key={column.key} sx={{ ...HEAD_CELL, ...(column.wrap && WRAPPED) }}>
          {column.label}
        </TableCell>)}
      </TableRow>
    </TableHead>
    <TableBody>
      {rows.map((row) => <TableRow key={row.key} hover={onRowClick != null}
        onClick={onRowClick ? () => onRowClick(row) : undefined}
        sx={{ backgroundColor: colorOf(row), ...(onRowClick && { cursor: 'pointer' }) }}>
        {columns.map((column) => <TableCell key={column.key} sx={{ ...VALUE_CELL, ...(column.wrap && WRAPPED) }}>
          <Value>{row[column.key]}</Value>
        </TableCell>)}
      </TableRow>)}
    </TableBody>
  </Table>;
}

/** [label, text] rows, label first. */
export function LabelledRows({ rows }) {
  return <Table size="small">
    <TableBody>
      {rows.map(([label, text]) => <TableRow key={label}>
        <TableCell sx={{ ...CELL, color: 'text.secondary', width: '1%' }}>{label}</TableCell>
        <TableCell sx={VALUE_CELL}><Value>{text}</Value></TableCell>
      </TableRow>)}
    </TableBody>
  </Table>;
}

/** A table of the rows, or a line saying there are none. */
export function rowsOrNone(columns, rows, colorOf, onRowClick) {
  return rows.length === 0 ? <PanelMessage>لا يوجد</PanelMessage>
    : <RowsTable columns={columns} rows={rows} colorOf={colorOf} onRowClick={onRowClick} />;
}

/** The fields over a panel's table: dates, and the like. */
function Controls({ children }) {
  return <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, px: 0.75, pt: 1, pb: 0.5 }}>
    {children}
  </Box>;
}

/** A panel's date (kind 'date', "YYYY-MM-DD") or date and time ('datetime', "YYYY-MM-DDTHH:mm"). */
export function DateField({ label, value, onChange, kind = 'date' }) {
  return <TextDateTimeField kind={kind} label={label} value={value} onChange={onChange}
    sx={{ width: kind === 'date' ? 190 : 280 }} />;
}

/**
 * A panel's data from the backend while it's visible: the last query's stays while the next one's loads, so moving
 * down the grid doesn't flicker.
 *
 * @param url     the panel's query; none: nothing to ask
 * @param version anything that changes when the answer may have (e.g. the open invoice's lines): asked again then
 */
function usePanelData(url, visible, version) {
  return useSWR(visible && url ? [url, version] : null, ([path]) => fetchJson(path), { keepPreviousData: true });
}

/**
 * A floating panel: its title, the fields over it, then what it shows once loaded.
 *
 * @param defaultBox where it's first shown in its window, and its size
 * @param body       (data) => what to show of the loaded data
 * @param note       shown instead of the data, when there's nothing to ask (e.g. a period that ends before it starts)
 */
export function DataPanel({ title, defaultBox, visible, onHide, url, version, controls, note, body }) {
  const { data, error } = usePanelData(url, visible && !note, version);

  const content = () => {
    if (note) {
      return <PanelMessage>{note}</PanelMessage>;
    }
    if (error) {
      return <Alert severity="error" sx={{ m: 1 }}>{error.message}</Alert>;
    }
    if (data === undefined) {
      return <PanelMessage>جارٍ التحميل…</PanelMessage>;
    }
    return body(data);
  };

  return <FloatingPanel title={title} defaultBox={defaultBox} visible={visible} onClose={onHide}>
    {visible && <>
      {controls && <Controls>{controls}</Controls>}
      {content()}
    </>}
  </FloatingPanel>;
}
