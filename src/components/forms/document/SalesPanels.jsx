'use client';

import { Typography } from '@mui/material';
import {
  DataPanel, DateField, LabelledRows, PanelsMenu, rowsOrNone, usePanelState, useShownPanelState,
} from './panelParts';
import { daysBefore, periodProblem } from '@/utils/panels';
import {
  customerSaleRows, demandRows, incomingRows, latestSixAm, nextSixAm, noteOf, SALES_PANEL_URLS, SALES_PANELS,
  SALES_DEFAULT_SHOWN, salesDetailsRows,
} from '@/utils/salesPanels';

/*
 * The sales invoice page's panels, each floating over the page (SalesPanelsService):
 * - the details of the product the page last pointed at (the entry row's, or the grid row the focus moved to), and
 *   the customer's posted sales of it since a date;
 * - what the customer asked for lately and didn't get, that the warehouse has free now, and the products that came
 *   into the warehouse lately and that it still has, with what the quotas leave of each for the customer: a click on
 *   one puts it in the entry row, with its quantity.
 * Which of them are on is chosen in the header's menu (SalesPanelsMenu), for as long as the page is open; a panel's
 * own fields (its dates) start afresh each time it's turned on or off.
 */

/**
 * Which panels are on ({ key: true/false }), the details only when the page opens, and setShown(key, on) to change
 * one.
 */
export const useShownSalesPanels = () => useShownPanelState(SALES_DEFAULT_SHOWN);

/** The header's button that turns the panels on and off. */
export function SalesPanelsMenu(props) {
  return <PanelsMenu panels={SALES_PANELS} {...props} />;
}

// Where each is first shown in its window: side by side under the header and the entry row, within a 1700-pixel-wide
// page
const DEFAULT_BOXES = {
  details: { x: 16, y: 190, width: 400, height: 250 },
  customerSales: { x: 432, y: 190, width: 400, height: 300 },
  demand: { x: 848, y: 190, width: 420, height: 320 },
  incoming: { x: 1284, y: 190, width: 400, height: 360 },
};

const CUSTOMER_SALE_COLUMNS = [
  { key: 'invoice', label: 'الفاتورة' },
  { key: 'date', label: 'تاريخ الترحيل' },
  { key: 'quantity', label: 'الكمية المباعة' },
  { key: 'discount', label: 'خصم البيع' },
];

const DEMAND_COLUMNS = [
  { key: 'product', label: 'الصنف', wrap: true },
  { key: 'remaining', label: 'المتبقي المطلوب' },
  { key: 'date', label: 'تاريخ الفاتورة' },
];

const INCOMING_COLUMNS = [
  { key: 'product', label: 'الصنف', wrap: true },
  { key: 'quota', label: 'الكوتا المتاحة' },
];

const titleOf = (key, productName) => {
  const title = SALES_PANELS.find((panel) => panel.key === key).title;
  return productName ? `${title} · ${productName}` : title;
};

/** A line under a list whose rows can be clicked, saying so. */
function PickHint({ children }) {
  return <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 0.75, pb: 0.5 }}>
    {children}
  </Typography>;
}

/** The product's details while selling it to the customer from the warehouse. */
function DetailsPanel({ page, visible, onHide, version }) {
  return <DataPanel title={titleOf('details', page.productName)} defaultBox={DEFAULT_BOXES.details} visible={visible}
    onHide={onHide} url={SALES_PANEL_URLS.details(page)} version={version}
    body={(details) => <LabelledRows rows={salesDetailsRows(details, page.customerId != null)} />} />;
}

const CUSTOMER_SALES_DAYS = 10;

/** The customer's posted sales of the product since a date (by default the last days), the latest first. */
function CustomerSalesPanel({ page, on, visible, onHide, version }) {
  const [from, setFrom] = usePanelState(() => daysBefore(CUSTOMER_SALES_DAYS), on);
  return <DataPanel title={titleOf('customerSales', page.productName)} defaultBox={DEFAULT_BOXES.customerSales}
    visible={visible} onHide={onHide} url={SALES_PANEL_URLS.customerSales({ ...page, from })} version={version}
    note={noteOf(['customer'], page) ?? (from ? null : 'اختر التاريخ')}
    controls={<DateField label="منذ تاريخ" value={from} onChange={setFrom} />}
    body={(sales) => rowsOrNone(CUSTOMER_SALE_COLUMNS, customerSaleRows(sales))} />;
}

const DEMAND_DAYS = 3;

/**
 * What the customer asked for since a date (by default the last days) and didn't get, that the warehouse has free now;
 * the products already on the invoice left out.
 */
function DemandPanel({ page, on, visible, onHide, version, onPick }) {
  const [from, setFrom] = usePanelState(() => daysBefore(DEMAND_DAYS), on);
  return <DataPanel title={titleOf('demand')} defaultBox={DEFAULT_BOXES.demand} visible={visible} onHide={onHide}
    url={SALES_PANEL_URLS.demand({ ...page, from })} version={version}
    note={noteOf(['customer', 'warehouse'], page) ?? (from ? null : 'اختر التاريخ')}
    controls={<DateField label="منذ تاريخ" value={from} onChange={setFrom} />}
    body={(demand) => {
      const rows = demandRows(demand, page.invoiceProductIds);
      return <>
        {onPick && rows.length > 0 && <PickHint>انقر صنفاً لإدخاله بالكمية المتبقية</PickHint>}
        {rowsOrNone(DEMAND_COLUMNS, rows, undefined, onPick && ((row) => onPick(row.productId, row.quantity)))}
      </>;
    }} />;
}

/**
 * The products that came into the warehouse in a period that it still has free, with what the quotas leave of each for
 * the customer, the most first; at first from the latest 06:00 to the next one (a whole quota day).
 */
function IncomingPanel({ page, on, visible, onHide, version, onPick }) {
  const [from, setFrom] = usePanelState(latestSixAm, on);
  const [to, setTo] = usePanelState(nextSixAm, on);
  return <DataPanel title={titleOf('incoming')} defaultBox={DEFAULT_BOXES.incoming} visible={visible} onHide={onHide}
    url={SALES_PANEL_URLS.incoming({ ...page, from, to })} version={version}
    note={noteOf(['customer', 'warehouse'], page) ?? periodProblem(from, to)}
    controls={<>
      <DateField kind="datetime" label="من" value={from} onChange={setFrom} />
      <DateField kind="datetime" label="إلى" value={to} onChange={setTo} />
    </>}
    body={(incoming) => {
      const rows = incomingRows(incoming);
      return <>
        {onPick && rows.length > 0 && <PickHint>انقر صنفاً لإدخاله (بكمية الكوتا إن وُجدت)</PickHint>}
        {rowsOrNone(INCOMING_COLUMNS, rows, undefined, onPick && ((row) => onPick(row.productId, row.quantity)))}
      </>;
    }} />;
}

/**
 * The page's panels, those the user may see and has on. The product's are shown only while there's a product to
 * follow.
 *
 * @param productId, productName the product the page last pointed at (none until one is)
 * @param customerId, warehouseId the invoice's (none while it has none)
 * @param invoiceId         the open invoice (none while new)
 * @param invoiceProductIds the open invoice's products (the demand panel leaves them out)
 * @param invoiceVersion    anything that changes when the open invoice's lines do: the panels ask again
 * @param shown, setShown   which panels are on (useShownSalesPanels)
 * @param allowed           (key) => whether the user may see the panel
 * @param onPick            (productId, quantity) => a product clicked in a list, into the entry row ('' quantity:
 *                          none to fill in); none while products can't be entered (the rows aren't clickable then)
 */
export function SalesPanels({
  productId, productName, customerId, warehouseId, invoiceId, invoiceProductIds, invoiceVersion, shown, setShown,
  allowed, onPick,
}) {
  const page = { productId, productName, customerId, warehouseId, invoiceId, invoiceProductIds };
  const props = (key, needsProduct) => ({
    page, version: invoiceVersion, on: shown[key], onHide: () => setShown(key, false),
    visible: allowed(key) && shown[key] && (!needsProduct || productId != null),
  });
  return <>
    {allowed('details') && <DetailsPanel {...props('details', true)} />}
    {allowed('customerSales') && <CustomerSalesPanel {...props('customerSales', true)} />}
    {allowed('demand') && <DemandPanel {...props('demand', false)} onPick={onPick} />}
    {allowed('incoming') && <IncomingPanel {...props('incoming', false)} onPick={onPick} />}
  </>;
}
