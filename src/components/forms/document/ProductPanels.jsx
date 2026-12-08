'use client';

import { Checkbox, FormControlLabel, Table, TableBody, TableCell, TableRow } from '@mui/material';
import {
  CELL, DataPanel, DateField, PanelMessage, PanelsMenu as AnyPanelsMenu, RowsTable, rowsOrNone, usePanelState, useShownPanelState, Value,
  VALUE_CELL,
} from './panelParts';
import {
  alternativeRows, daysBefore, DEFAULT_SHOWN, demandRows, PANEL_URLS, PANELS, periodProblem, purchaseRows, saleRows,
  unpostedRows,
} from '@/utils/productPanels';

/*
 * The purchase invoice page's product panels besides its details (ProductDetailsPanel), each floating over the page and
 * following the product the page last pointed at: the unposted purchase invoices that have it; its posted purchases
 * and sales since a date; the other faxes' offers the suggestion recorded for the invoice's line of it; and what was
 * sold and asked for of it in a period. Which of them are on is chosen in the header's menu (PanelsMenu), for as long
 * as the page is open; a panel's own fields (its dates and ticks) start afresh each time it's turned on or off.
 */

/**
 * Which panels are on ({ key: true/false }, utils/productPanels.PANELS), the details only when the page opens, and
 * setShown(key, on) to change one.
 */
export const useShownPanels = () => useShownPanelState(DEFAULT_SHOWN);

/** The header's button that turns the panels on and off (panelParts.PanelsMenu). */
export function PanelsMenu(props) {
  return <AnyPanelsMenu panels={PANELS} {...props} />;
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

// The open invoice's row among the unposted ones
const OPEN_INVOICE_COLOR = '#fff9c4';

/**
 * Whether to count the invoice's warehouse only: off (all warehouses) until ticked; it can't be ticked, and counts as
 * off, while the invoice has no warehouse.
 */
function WarehouseOnly({ checked, onChange, warehouseId }) {
  return <FormControlLabel sx={{ mx: 0 }} label="مخزن الفاتورة فقط" disabled={warehouseId == null}
    control={<Checkbox size="small" checked={checked && warehouseId != null}
      onChange={(event) => onChange(event.target.checked)} />} />;
}

/** A panel of the product: its title is the panel's and the product's name (panelParts.DataPanel). */
function Panel({ panelKey, productName, ...props }) {
  const panel = PANELS.find((candidate) => candidate.key === panelKey);
  return <DataPanel title={`${panel.title} · ${productName ?? ''}`} defaultBox={DEFAULT_BOXES[panelKey]} {...props} />;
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
function SincePanel({ panelKey, days, columns, rowsOf, productId, productName, warehouseId, on, visible, onHide }) {
  const [from, setFrom] = usePanelState(() => daysBefore(days), on);
  const [warehouseOnly, setWarehouseOnly] = usePanelState(() => false, on);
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
function DemandPanel({ productId, productName, warehouseId, on, visible, onHide }) {
  const [from, setFrom] = usePanelState(() => daysBefore(DEMAND_DAYS), on);
  const [to, setTo] = usePanelState(() => daysBefore(0), on);
  const [warehouseOnly, setWarehouseOnly] = usePanelState(() => false, on);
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
    productId, productName, on: shown[key], visible: allowed(key) && shown[key] && productId != null,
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
