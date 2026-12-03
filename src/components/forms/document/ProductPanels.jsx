'use client';

import ViewQuiltIcon from '@mui/icons-material/ViewQuilt';
import {
  Alert, Box, Button, Checkbox, FormControlLabel, ListItemIcon, ListItemText, Menu, MenuItem, Table, TableBody,
  TableCell, TableHead, TableRow, Typography,
} from '@mui/material';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import useSWR from 'swr';
import FloatingPanel from '@/components/dashboard/FloatingPanel';
import { TextDateTimeField } from '@/components/ui/DateTimeFields';
import { fetchJson } from '@/utils/fetchJson';
import {
  alternativeRows, daysBefore, demandRows, PANEL_URLS, PANELS, periodProblem, purchaseRows, saleRows,
  shownPanelsFrom, unpostedRows,
} from '@/utils/productPanels';

/*
 * The purchase invoice page's product panels besides its details (ProductDetailsPanel), each floating over the page and
 * following the product the page last pointed at: the unposted purchase invoices that have it; its posted purchases
 * and sales since a date; the other faxes' offers the suggestion recorded for the invoice's line of it; and what was
 * sold and asked for of it in a period. Which of them are on is chosen in the header's menu (PanelsMenu) and kept on
 * this computer.
 */

// --- which panels are on, kept on this computer ---

const STORAGE_KEY = 'erp.purchaseInvoice.panels';
// Said when this tab changes the choice: the storage event only tells the other tabs
const CHANGED_EVENT = 'erp-purchase-panels-changed';

function subscribe(onChange) {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
}

const storedText = () => window.localStorage.getItem(STORAGE_KEY);
// None on the server and while the page is hydrated: the defaults then
const noStoredText = () => null;

/**
 * Which panels are on ({ key: true/false }, utils/productPanels.PANELS), as last chosen on this computer, and
 * setShown(key, on) to change one.
 */
export function useShownPanels() {
  const text = useSyncExternalStore(subscribe, storedText, noStoredText);
  const shown = useMemo(() => shownPanelsFrom(text), [text]);
  const setShown = useCallback((key, on) => {
    const next = { ...shownPanelsFrom(storedText()), [key]: on };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }, []);
  return [shown, setShown];
}

/**
 * The header's button that turns the panels on and off: a menu of the panels the user may see, each with its tick. The
 * menu stays open while ticking.
 *
 * @param allowed (key) => whether the user may see the panel (its permission)
 */
export function PanelsMenu({ shown, setShown, allowed }) {
  const [anchor, setAnchor] = useState(null);
  const panels = PANELS.filter((panel) => allowed(panel.key));
  if (panels.length === 0) {
    return null;
  }
  return <>
    <Button size="small" variant="outlined" startIcon={<ViewQuiltIcon />} sx={{ flexShrink: 0 }}
      onClick={(event) => setAnchor(event.currentTarget)}>
      اللوحات
    </Button>
    <Menu anchorEl={anchor} open={anchor != null} onClose={() => setAnchor(null)}>
      {panels.map((panel) => <MenuItem key={panel.key} dense onClick={() => setShown(panel.key, !shown[panel.key])}>
        <ListItemIcon><Checkbox size="small" edge="start" checked={shown[panel.key]} tabIndex={-1} disableRipple /></ListItemIcon>
        <ListItemText>{panel.title}</ListItemText>
      </MenuItem>)}
    </Menu>
  </>;
}

// --- the panels' parts ---

// Where each is first shown in its window, tiled beside the details panel (16, 190, 560 × 420) so none hides another's
// fields: two columns of two to its side, the alternatives (the widest table) under it; under the header and the entry
// row, within a 1700-pixel-wide page
const DEFAULT_BOXES = {
  unposted: { x: 592, y: 190, width: 560, height: 260 },
  demand: { x: 1168, y: 190, width: 520, height: 260 },
  purchases: { x: 592, y: 466, width: 560, height: 300 },
  sales: { x: 1168, y: 466, width: 520, height: 300 },
  alternatives: { x: 16, y: 626, width: 560, height: 300 },
};

// Low rows in the tables' usual text size, black lines between them (as the details panel has them). Numbers and dates
// stay on one line; names (a column marked wrap) wrap, so the table fits its panel
const CELL = { py: 0.125, px: 0.75, borderBottom: 1, borderColor: 'common.black', whiteSpace: 'nowrap' };
const WRAPPED = { whiteSpace: 'normal', minWidth: 72 };
const HEAD_CELL = { ...CELL, fontWeight: 700, backgroundColor: 'grey.100' };
const VALUE_CELL = { ...CELL, fontWeight: 600 };
// The open invoice's row among the unposted ones
const OPEN_INVOICE_COLOR = '#fff9c4';

function PanelMessage({ children }) {
  return <Typography variant="body2" color="text.secondary" sx={{ px: 0.75, py: 0.5 }}>{children}</Typography>;
}

/** A value isolated from the text around it, in the direction of its first letter (as the details panel does). */
function Value({ children }) {
  return <bdi dir="auto">{children}</bdi>;
}

/**
 * A table of rows (objects with a key) under their columns ({ key, label, wrap? }): a wrap column's text wraps.
 *
 * @param colorOf (row) => a row's background, or nothing
 */
function RowsTable({ columns, rows, colorOf = () => undefined }) {
  return <Table size="small" stickyHeader>
    <TableHead>
      <TableRow>
        {columns.map((column) => <TableCell key={column.key} sx={{ ...HEAD_CELL, ...(column.wrap && WRAPPED) }}>
          {column.label}
        </TableCell>)}
      </TableRow>
    </TableHead>
    <TableBody>
      {rows.map((row) => <TableRow key={row.key} sx={{ backgroundColor: colorOf(row) }}>
        {columns.map((column) => <TableCell key={column.key} sx={{ ...VALUE_CELL, ...(column.wrap && WRAPPED) }}>
          <Value>{row[column.key]}</Value>
        </TableCell>)}
      </TableRow>)}
    </TableBody>
  </Table>;
}

/** The fields over a panel's table: dates, and whether to count the invoice's warehouse only. */
function Controls({ children }) {
  return <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, px: 0.75, pt: 1, pb: 0.5 }}>
    {children}
  </Box>;
}

function DateField({ label, value, onChange }) {
  return <TextDateTimeField kind="date" label={label} value={value} onChange={onChange} sx={{ width: 190 }} />;
}

/**
 * Whether to count the invoice's warehouse only: off (all warehouses) until ticked; it can't be ticked, and counts as
 * off, while the invoice has no warehouse.
 */
function WarehouseOnly({ checked, onChange, warehouseId }) {
  return <FormControlLabel sx={{ mx: 0 }} label="مخزن الفاتورة فقط" disabled={warehouseId == null}
    control={<Checkbox size="small" checked={checked && warehouseId != null}
      onChange={(event) => onChange(event.target.checked)} />} />;
}

/**
 * A panel's data from the backend while it's visible: the last product's stays while the next one's loads, so moving
 * down the grid doesn't flicker.
 *
 * @param url     the panel's query (utils/productPanels.PANEL_URLS); none: nothing to ask
 * @param version anything that changes when the answer may have (e.g. the open invoice's line of the product): asked
 *                again then
 */
function usePanelData(url, visible, version) {
  return useSWR(visible && url ? [url, version] : null, ([path]) => fetchJson(path), { keepPreviousData: true });
}

/**
 * A panel: its title (the panel's and the product's name), the fields over it, then what it shows once loaded.
 *
 * @param body (data) => what to show of the loaded data
 * @param note shown instead of the data, when there's nothing to ask (e.g. a period that ends before it starts)
 */
function Panel({ panelKey, productName, visible, onHide, url, version, controls, note, body }) {
  const panel = PANELS.find((candidate) => candidate.key === panelKey);
  const { data, error } = usePanelData(url, visible, version);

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

  return <FloatingPanel title={`${panel.title} · ${productName ?? ''}`} defaultBox={DEFAULT_BOXES[panelKey]}
    visible={visible} onClose={onHide}>
    {visible && <>
      {controls && <Controls>{controls}</Controls>}
      {content()}
    </>}
  </FloatingPanel>;
}

/** A table of the rows, or a line saying there are none. */
function rowsOrNone(columns, rows, colorOf) {
  return rows.length === 0 ? <PanelMessage>لا يوجد</PanelMessage>
    : <RowsTable columns={columns} rows={rows} colorOf={colorOf} />;
}

// --- the panels ---

const UNPOSTED_COLUMNS = [
  { key: 'invoice', label: 'الفاتورة' },
  { key: 'status', label: 'الحالة' },
  { key: 'supplier', label: 'المورد', wrap: true },
  { key: 'date', label: 'التاريخ' },
  { key: 'quantity', label: 'الكمية' },
  { key: 'bonus', label: 'البونص' },
  { key: 'discount', label: 'خصم الشراء' },
];

/** The unposted purchase invoices that have the product, the open one coloured. */
function UnpostedPanel({ productId, productName, invoiceId, invoiceVersion, visible, onHide }) {
  return <Panel panelKey="unposted" productName={productName} visible={visible} onHide={onHide}
    url={PANEL_URLS.unposted({ productId })} version={invoiceVersion}
    body={(invoices) => rowsOrNone(UNPOSTED_COLUMNS, unpostedRows(invoices, invoiceId),
      (row) => (row.isOpen ? OPEN_INVOICE_COLOR : undefined))} />;
}

const WAREHOUSE_COLUMN = { key: 'warehouse', label: 'المخزن', wrap: true };

const PURCHASE_COLUMNS = [
  { key: 'invoice', label: 'الفاتورة' },
  { key: 'supplier', label: 'المورد', wrap: true },
  { key: 'date', label: 'تاريخ الترحيل' },
  { key: 'quantity', label: 'الكمية' },
  { key: 'bonus', label: 'البونص' },
  { key: 'discount', label: 'خصم الشراء' },
];

const SALE_COLUMNS = [
  { key: 'invoice', label: 'الفاتورة' },
  { key: 'date', label: 'تاريخ الترحيل' },
  { key: 'discount', label: 'الخصم' },
  { key: 'quantity', label: 'الكمية' },
];

/** The columns, with the warehouse's after the first while all warehouses are counted. */
const withWarehouse = (columns, allWarehouses) => (allWarehouses
  ? [columns[0], WAREHOUSE_COLUMN, ...columns.slice(1)] : columns);

/**
 * The product's posted purchases or sales since a date (by default the days before today), in all warehouses or in
 * the invoice's.
 */
function SincePanel({ panelKey, days, columns, rowsOf, productId, productName, warehouseId, visible, onHide }) {
  const [from, setFrom] = useState(() => daysBefore(days));
  const [warehouseOnly, setWarehouseOnly] = useState(false);
  const onlyWarehouse = warehouseOnly && warehouseId != null;
  return <Panel panelKey={panelKey} productName={productName} visible={visible} onHide={onHide}
    url={PANEL_URLS[panelKey]({ productId, from, warehouseId: onlyWarehouse ? warehouseId : null })}
    note={from ? null : 'اختر التاريخ'}
    controls={<>
      <DateField label="منذ تاريخ" value={from} onChange={setFrom} />
      <WarehouseOnly checked={warehouseOnly} onChange={setWarehouseOnly} warehouseId={warehouseId} />
    </>}
    body={(invoices) => rowsOrNone(withWarehouse(columns, !onlyWarehouse), rowsOf(invoices))} />;
}

const ALTERNATIVE_COLUMNS = [
  { key: 'fax', label: 'الفاكس' },
  { key: 'supplier', label: 'المورد', wrap: true },
  { key: 'supplierProductName', label: 'اسم الصنف عند المورد', wrap: true },
  { key: 'supplierPublicPrice', label: 'سعر الجمهور عند المورد', wrap: true },
  { key: 'publicPrice', label: 'سعر الجمهور لدينا', wrap: true },
  { key: 'discount', label: 'الخصم' },
  { key: 'productName', label: 'اسم الصنف لدينا', wrap: true },
];

/** The other faxes' offers the purchase suggestion recorded for the invoice's line of the product. */
function AlternativesPanel({ productId, productName, invoiceId, invoiceVersion, visible, onHide }) {
  return <Panel panelKey="alternatives" productName={productName} visible={visible} onHide={onHide}
    url={PANEL_URLS.alternatives({ productId, invoiceId })} version={invoiceVersion}
    note={invoiceId == null ? 'لا بدائل لفاتورة جديدة' : null}
    body={(alternatives) => (alternatives.length === 0
      ? <PanelMessage>لا توجد فاكسات بديلة مسجلة لهذا الصنف في الفاتورة (تسجل لأصناف المسودة المنشأة من صفحة اقتراح الشراء)</PanelMessage>
      : <RowsTable columns={ALTERNATIVE_COLUMNS} rows={alternativeRows(alternatives)} />)} />;
}

const DEMAND_DAYS = 10;

/** What was sold and asked for of the product in a period (by default the last days), in all warehouses or one. */
function DemandPanel({ productId, productName, warehouseId, visible, onHide }) {
  const [from, setFrom] = useState(() => daysBefore(DEMAND_DAYS));
  const [to, setTo] = useState(() => daysBefore(0));
  const [warehouseOnly, setWarehouseOnly] = useState(false);
  const onlyWarehouse = warehouseOnly && warehouseId != null;
  return <Panel panelKey="demand" productName={productName} visible={visible} onHide={onHide}
    url={PANEL_URLS.demand({ productId, from, to, warehouseId: onlyWarehouse ? warehouseId : null })}
    note={periodProblem(from, to)}
    controls={<>
      <DateField label="من" value={from} onChange={setFrom} />
      <DateField label="إلى" value={to} onChange={setTo} />
      <WarehouseOnly checked={warehouseOnly} onChange={setWarehouseOnly} warehouseId={warehouseId} />
    </>}
    body={(demand) => <Table size="small">
      <TableBody>
        {demandRows(demand).map(([label, text]) => <TableRow key={label}>
          <TableCell sx={{ ...CELL, color: 'text.secondary', width: '1%' }}>{label}</TableCell>
          <TableCell sx={VALUE_CELL}><Value>{text}</Value></TableCell>
        </TableRow>)}
      </TableBody>
    </Table>} />;
}

/**
 * The page's panels besides the details, those the user may see and has on; each is shown only while there's a
 * product to follow.
 *
 * @param productId      the product the page last pointed at (none until one is)
 * @param productName    its name, for the titles
 * @param invoiceId      the open invoice (none while new)
 * @param invoiceVersion anything that changes when the open invoice does: the panels that show it ask again
 * @param warehouseId    the invoice's warehouse (none while it has none)
 * @param shown, setShown which panels are on (useShownPanels)
 * @param allowed        (key) => whether the user may see the panel
 */
export function ProductPanels({
  productId, productName, invoiceId, invoiceVersion, warehouseId, shown, setShown, allowed,
}) {
  const props = (key) => ({
    productId, productName, visible: allowed(key) && shown[key] && productId != null,
    onHide: () => setShown(key, false),
  });
  return <>
    {allowed('unposted') && <UnpostedPanel {...props('unposted')} invoiceId={invoiceId}
      invoiceVersion={invoiceVersion} />}
    {allowed('purchases') && <SincePanel {...props('purchases')} panelKey="purchases" days={30}
      columns={PURCHASE_COLUMNS} rowsOf={purchaseRows} warehouseId={warehouseId} />}
    {allowed('sales') && <SincePanel {...props('sales')} panelKey="sales" days={10} columns={SALE_COLUMNS}
      rowsOf={saleRows} warehouseId={warehouseId} />}
    {allowed('alternatives') && <AlternativesPanel {...props('alternatives')} invoiceId={invoiceId}
      invoiceVersion={invoiceVersion} />}
    {allowed('demand') && <DemandPanel {...props('demand')} warehouseId={warehouseId} />}
  </>;
}
