'use client';

import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import UndoIcon from '@mui/icons-material/Undo';
import { Alert, Box, Typography } from '@mui/material';
import { Big, RoundingMode } from 'bigdecimal.js';
import useSWR from 'swr';
import { useMemo, useRef } from 'react';
import { parsePercent } from '@/utils/decimals';
import { fetchJson } from '@/utils/fetchJson';
import { SALES_CHANGE_DISCOUNTS, SALES_POST_WITHOUT_BATCHES, usePermissions } from '@/utils/usePermissions';
import { formatAmount, GAIN_COLOR, isNonZero, LOSS_COLOR, NUMBER_CELL } from './document/amounts';
import { useOptions, withoutFlagged } from './document/comboboxOptions';
import { DocumentActions, Total } from './document/DocumentActions';
import {
  DescriptionField, DocumentTitle, documentStatus, HeaderCombobox, HeaderRow,
} from './document/DocumentHeader';
import { DocumentAlerts, DocumentWindow, NEW_DOCUMENT_HINT, SideBySide } from './document/DocumentLayout';
import { BatchPicker, EntryField, EntryRow, OkButton, ProductField } from './document/EntryFields';
import {
  checkOptionalDiscount, checkQuantity, hasErrors, headerProblem, missingProduct, underMinimumQuestion,
} from './document/entryChecks';
import { amountColumn, deleteColumn, expiryColumn, LinesGrid, textColumn } from './document/LinesGrid';
import { SalesPanels, SalesPanelsMenu, useShownSalesPanels } from './document/SalesPanels';
import { PacketsFields, SAVE_PACKETS } from './document/PacketsFields';
import { ScanBox } from './document/ScanBox';
import { SerialsSection } from './document/SerialsSection';
import { useDocument } from './document/useDocument';
import { useEntryRow } from './document/useEntryRow';
import { useFollowedProduct } from './document/useFollowedProduct';
import { openPrintout } from '@/components/print/printPages';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { SALES_PANELS } from '@/utils/salesPanels';
import { discountFieldLabel, SALES_DISCOUNT_LABEL } from '@/utils/vatMethods';

/*
 * The sales invoice document: stock sold to a customer, on credit.
 *
 * 1. The header (customer, warehouse, description) is typed in and saved as each field is left. The first product's
 *    OK creates the draft; once it has lines, the customer and the warehouse stay (its lines were priced and reserved
 *    for them).
 * 2. Its products: the entry row sends a product and the quantity the customer asked for. The backend sells as much
 *    of it as is free (stock neither expired nor recalled, less what other drafts hold), 0 when none is, and records
 *    what was asked for: the shortfall is demand for the shortages report. The discount, VAT included (خصم ثم خصم: a unit's VAT comes
 *    from the product's minimum discount), is worked out by the backend (the product's average cost with that VAT as a
 *    discount, less the customer's tier's) and recorded; a user who may change discounts may type another. A
 *    discount under the product's minimum is asked about first. A draft reserves what its lines sold: the quantity
 *    shows what's free to sell, and what of it would be sold.
 * 3. Optionally, their batches (إدخال التشغيلات): batches named for some or all of a product's units, from the
 *    warehouse's, each with its pieces without a serial that are free; and the serialized pieces, scanned by their
 *    serials (السيريالات). Posting chooses the batches of the other units itself (FEFO or LIFO, in الإعدادات), passing
 *    by batches holding serialized pieces, and says which products those are first.
 *
 * Panels float over the page (SalesPanels, turned on and off in the header's menu): the details of the product the
 * page last pointed at (an entry row's, or the grid row the focus moved to) and the customer's latest sales of it;
 * what the customer asked for lately that the warehouse has free now; and what came into the warehouse lately, with
 * what the quotas leave of it. A click on a product in those lists puts it in the entry row, with its quantity.
 *
 * Posting straight from the products, without the batches phase, is for users who may. It's refused when the
 * customer's balance plus the total goes over their credit limit, and warns first about lines sold under their cost
 * and an invoice that sold nothing (it posts with zero totals and an empty entry, keeping its requests). Lines that
 * sold nothing post nothing and aren't printed. A posted invoice can't change; it shows the batches its goods were
 * taken from.
 */

const EMPTY_HEADER = { customerId: null, warehouseId: null, description: '' };
const EMPTY_LINE = { productId: null, requestedQuantity: '', discountPercent: '' };
// quantityFilled: the quantity is what was left of the product without a batch, filled in (not typed)
const EMPTY_BATCH = { productId: null, batch: null, quantity: '', quantityFilled: false };
const NO_BATCHES = [];

const BATCH_ORDER_LABELS = { FEFO: 'الأقرب انتهاءً أولاً', LIFO: 'آخر وارد أولاً' };
const PANEL_PERMISSIONS = Object.fromEntries(SALES_PANELS.map((panel) => [panel.key, panel.permission]));

const headerFrom = (loaded) => ({
  customerId: loaded.customerId,
  warehouseId: loaded.warehouseId,
  description: loaded.description ?? '',
});

const headerBody = (header) => ({
  customerId: header.customerId,
  warehouseId: header.warehouseId,
  description: header.description.trim() || null,
});

/** What a new invoice's header lacks for its first line: the customer, then what every document needs. */
const salesHeaderProblem = (header) => (header.customerId == null ? 'حدّد العميل أولاً' : headerProblem(header));

/** The discount and stock the backend works out for the entry row's product, before it's sent. */
function linePricingUrl(header, productId, invoiceId) {
  if (productId == null || header.customerId == null || header.warehouseId == null) {
    return null;
  }
  const params = new URLSearchParams({
    customerId: header.customerId, warehouseId: header.warehouseId, productId,
  });
  if (invoiceId != null) {
    params.set('invoiceId', invoiceId);
  }
  return `/api/sales-invoices/line-pricing?${params}`;
}

/** The batches of the product that may be named for a line, each with what's free of it. */
function batchOptionsUrl(productId, warehouseId, invoiceId) {
  if (productId == null || warehouseId == null) {
    return null;
  }
  const params = new URLSearchParams({ productId, warehouseId, invoiceId });
  return `/api/sales-invoices/batch-options?${params}`;
}

/**
 * What a unit of a line selling the units sells for without VAT at the discount (VAT included), as the backend works
 * it out after OK (VatMethod, Pricing.perUnit): the units are paid units × price × (100 − discount) ÷ 100 (to 7
 * decimals, then piasters) and carry units × a unit's VAT (to piasters); the net is the rest, ÷ units to 7 decimals. A
 * line selling none is priced as one unit.
 *
 * @param {string} publicPrice
 * @param {string} discountPercent
 * @param {string} vatPerUnit
 * @param {Big} sold
 * @returns {Big}
 */
function unitPriceAt(publicPrice, discountPercent, vatPerUnit, sold) {
  const units = sold.signum() > 0 ? sold : Big(1);
  const withVat = Big(publicPrice).multiply(units).multiply(Big(100).subtract(Big(discountPercent)))
    .divide(Big(100), 7, RoundingMode.HALF_UP).setScale(2, RoundingMode.HALF_UP);
  const vat = Big(vatPerUnit).multiply(units).setScale(2, RoundingMode.HALF_UP);
  return withVat.subtract(vat).divide(units, 7, RoundingMode.HALF_UP);
}

/**
 * What a unit of a line selling the units would cost posted, as the backend works it out (StockService
 * averageIssueValue, then Pricing.perUnit): the units' share of the warehouse's stock value (value × units ÷ quantity,
 * to piasters; all of it for all the units) ÷ units, to 7 decimals. A line selling none is costed as one unit. The
 * average cost while the warehouse has fewer units; null without stock.
 *
 * @param pricing the line's pricing: { unitCost, stockQuantity, stockValue }
 * @param {Big} sold
 * @returns {Big | null}
 */
function unitCostAt(pricing, sold) {
  if (pricing.unitCost == null) {
    return null;
  }
  const units = sold.signum() > 0 ? sold : Big(1);
  const stockQuantity = Big(pricing.stockQuantity);
  if (stockQuantity.compareTo(units) < 0) {
    return Big(pricing.unitCost);
  }
  const issued = stockQuantity.compareTo(units) === 0 ? Big(pricing.stockValue)
    : Big(pricing.stockValue).multiply(units).divide(stockQuantity, 2, RoundingMode.HALF_UP);
  return issued.divide(units, 7, RoundingMode.HALF_UP);
}

/**
 * What a line requesting the quantity sells: the smallest of what was requested, what is free (at least zero), and
 * any active customer or user quota left unless the user skips the quotas (as the backend works out).
 */
function soldOf(requested, pricing) {
  const available = Big(pricing.available);
  let sold = Big(requested);
  let free = Big(0);
  if (available.signum() > 0) {
    free = available;
  }
  if (free.compareTo(sold) < 0) {
    sold = free;
  }
  if (pricing.quotaSkipped) {
    return sold;
  }
  if (pricing.customerQuotaLeft != null) {
    const customerLeft = Big(pricing.customerQuotaLeft);
    if (customerLeft.compareTo(sold) < 0) {
      sold = customerLeft;
    }
  }
  if (pricing.userQuotaLeft != null) {
    const userLeft = Big(pricing.userQuotaLeft);
    if (userLeft.compareTo(sold) < 0) {
      sold = userLeft;
    }
  }
  return sold;
}

/**
 * The product entry row's errors by field, and the line to send when it has none.
 *
 * @param pricing what the backend worked out for the line (free stock and quotas left); null while it isn't known
 * @param batched the units of the line named in batches before the draft went back to its products phase; null for
 *                none
 */
function checkLineEntry(entry, pricing, batched) {
  const quantity = checkQuantity(entry.requestedQuantity);
  const discount = checkOptionalDiscount(entry.discountPercent);
  let sold = null;
  if (quantity.quantity != null && pricing != null) {
    sold = soldOf(quantity.quantity, pricing);
  }
  const underBatched = sold != null && batched != null && sold.compareTo(Big(batched)) < 0;
  const errors = {
    productId: missingProduct(entry.productId),
    requestedQuantity: quantity.error ?? (underBatched ? `حُدّدت تشغيلات لـ ${formatAmount(batched)}` : null),
    discountPercent: discount.error,
  };
  if (hasErrors(errors)) {
    return { errors, line: null };
  }
  return {
    errors,
    line: { productId: entry.productId, requestedQuantity: quantity.quantity, discountPercent: discount.discount },
  };
}

/**
 * Under the requested quantity: what's free, any active customer or user quota left (marked when the user skips the
 * quotas), and what of the quantity typed would be sold when that's less.
 */
function requestedHelp(requested, pricing) {
  let text = `المتاح ${formatAmount(pricing.available)}`;
  if (pricing.customerQuotaLeft != null) {
    text += ` · كوتا العميل ${formatAmount(pricing.customerQuotaLeft)}`;
  }
  if (pricing.userQuotaLeft != null) {
    text += ` · كوتا المستخدم ${formatAmount(pricing.userQuotaLeft)}`;
  }
  if (pricing.quotaSkipped) {
    text += ' (متخطاة)';
  }
  const quantity = checkQuantity(requested).quantity;
  if (quantity != null) {
    const sold = soldOf(quantity, pricing);
    if (Big(quantity).compareTo(sold) > 0) {
      text += ` · يُباع ${formatAmount(sold.toPlainString())} فقط`;
    }
  }
  return text;
}

/** The batch entry row's errors by field, and the batch to send when it has none. */
function checkBatchEntry(entry, invoiceLine) {
  const quantity = checkQuantity(entry.quantity);
  const errors = {
    productId: invoiceLine ? null : 'حدّد الصنف',
    batch: entry.batch ? null : 'اختر التشغيلة',
    quantity: quantity.error,
  };
  if (hasErrors(errors)) {
    return { errors, batch: null };
  }
  return {
    errors,
    batch: { batchNumber: entry.batch.batchNumber, expiryDate: entry.batch.expiryDate, quantity: quantity.quantity },
  };
}

/** Whether the line sold more than the warehouse has free of its product now (another document took some since). */
const isShort = (line) => line.available != null && Big(line.quantity).compareTo(Big(line.available)) > 0;

/** Whether the line sold less than the customer asked for. */
const isUnmet = (line) => Big(line.quantity).compareTo(Big(line.requestedQuantity)) < 0;

const unitPriceColumn = {
  field: 'unitPrice', headerName: 'سعر الوحدة بدون ضريبة', flex: 1, minWidth: 110,
  valueFormatter: ({ value }) => formatAmount(value),
  cellStyle: ({ data }) => ({ ...NUMBER_CELL, ...(data.belowCost && { color: LOSS_COLOR, fontWeight: 700 }) }),
  tooltipValueGetter: ({ data }) => (data.belowCost ? 'تحت التكلفة' : undefined),
};

const soldColumn = {
  field: 'quantity', headerName: 'المباع', flex: 1, minWidth: 80,
  valueFormatter: ({ value }) => formatAmount(value),
  cellStyle: ({ data }) => ({ ...NUMBER_CELL, ...(isUnmet(data) && { color: LOSS_COLOR, fontWeight: 700 }) }),
  tooltipValueGetter: ({ data }) => (isUnmet(data) ? 'أقل من المطلوب' : undefined),
};

const availableColumn = {
  field: 'available', headerName: 'المتاح', flex: 1, minWidth: 80,
  headerTooltip: 'رصيد المخزن من التشغيلات غير منتهية الصلاحية وغير المسحوبة بمنشور، ناقص ما تحجزه فواتير المبيعات'
    + ' غير المرحَّلة الأخرى',
  valueFormatter: ({ value }) => formatAmount(value),
  cellStyle: ({ data }) => ({ ...NUMBER_CELL, ...(isShort(data) && { color: LOSS_COLOR, fontWeight: 700 }) }),
};

const batchedColumn = {
  field: 'unbatchedQuantity', headerName: 'بدون تشغيلة', flex: 1, minWidth: 90,
  valueFormatter: ({ value }) => formatAmount(value),
  cellStyle: ({ data }) => ({ ...NUMBER_CELL, color: isNonZero(data.unbatchedQuantity) ? LOSS_COLOR : GAIN_COLOR }),
};

// showsUnbatched: in the batches phase, or back in the products phase with batches named before
const lineColumns = ({ showsUnbatched, isPosted, readOnly, onDelete }) => [
  textColumn('productName', 'الصنف', { flex: 2, minWidth: 140 }),
  amountColumn('requestedQuantity', 'المطلوب', 80),
  soldColumn,
  ...(isPosted ? [] : [availableColumn]),
  ...(showsUnbatched && !isPosted ? [batchedColumn] : []),
  amountColumn('publicPrice', 'سعر الجمهور', 85),
  amountColumn('discountPercent', SALES_DISCOUNT_LABEL, 110),
  unitPriceColumn,
  amountColumn('unitCost', 'تكلفة الوحدة بدون ضريبة', 110),
  amountColumn('costDiscountPercent', 'خصم التكلفة شامل الضريبة %', 120),
  amountColumn('netAmount', 'الصافي بدون ضريبة', 110),
  amountColumn('vatPercent', 'الضريبة %', 80),
  amountColumn('vatAmount', 'الضريبة', 85),
  ...deleteColumn(readOnly, onDelete),
];

const batchColumns = ({ isPosted, onDelete }) => [
  textColumn('productName', 'الصنف', { flex: 2, minWidth: 140 }),
  textColumn('batchNumber', 'التشغيلة'),
  expiryColumn(),
  amountColumn('quantity', 'الكمية', 85),
  ...deleteColumn(isPosted, onDelete, (row) => `${row.productName} ${row.batchNumber}`),
];

/** "name: what" for each line, one per line of the message. */
const listed = (lines, what) => lines.map((line) => `- ${line.productName}: ${what(line)}`).join('\n');

export default function SalesInvoiceForm({ formId, formTitle, invoiceId }) {
  const customers = useOptions('customers');
  const warehouses = useOptions('warehouses');
  const products = useOptions('products');
  const permissions = usePermissions();
  const { data: settings } = useSWR('/api/settings', fetchJson);
  const confirm = useConfirm();
  const doc = useDocument({
    api: '/api/sales-invoices', documentId: invoiceId, formId, formTitle, page: '/dashboard/sales-invoice',
    idParam: 'invoiceId', emptyHeader: EMPTY_HEADER, headerFrom, headerBody,
  });
  const { document: invoice, header, editable, isDraft, isPosted } = doc;
  const lineRow = useEntryRow(EMPTY_LINE);
  const batchRow = useEntryRow(EMPTY_BATCH);
  // The panels' product: the entry rows' or the grids' last pointed at
  const [followedProductId, follow] = useFollowedProduct([lineRow.entry.productId, batchRow.entry.productId]);
  const [shownPanels, setShownPanel] = useShownSalesPanels();
  const mayShowPanel = (key) => permissions.has(PANEL_PERMISSIONS[key]);

  const productRef = useRef(null);
  const quantityRef = useRef(null);
  const discountRef = useRef(null);
  const okRef = useRef(null);
  const batchProductRef = useRef(null);
  const batchRef = useRef(null);
  const batchQuantityRef = useRef(null);
  const batchOkRef = useRef(null);

  const lines = useMemo(() => invoice?.lines ?? [], [invoice]);
  const invoiceProductIds = useMemo(() => lines.map((line) => line.productId), [lines]);
  // What the panels ask again on: the invoice's lines (what's free, the quotas left and the discounts follow them)
  const panelsVersion = [invoice?.status, ...lines.map((line) =>
    `${line.productId}:${line.requestedQuantity}:${line.quantity}:${line.discountPercent}`)].join('|');
  const hasLines = lines.length > 0;
  const batchesPhase = invoice != null && invoice.status === 'BATCHES';
  // The products are entered, changed and deleted only in the products phase: fixed in the batches phase, until the
  // draft goes back (with the batches named so far)
  const entersProducts = editable && !batchesPhase;
  const hasNamedBatches = lines.some((line) => line.batches.length > 0);
  // A posted invoice's batches are those its goods were taken from
  const showsBatches = batchesPhase || isPosted;
  // The serials section's rows: the lines that sold some, each taking serials for its units not named by batch
  const serialRows = useMemo(() => lines.filter((line) => isNonZero(line.quantity)).map((line) => ({
    ...line, rowId: line.id, limit: Big(line.quantity).subtract(Big(line.batchedQuantity)).toPlainString(),
  })), [lines]);
  const batchRows = useMemo(() => lines.flatMap((line) => line.batches.map((batch) => ({
    ...batch, lineId: line.id, productId: line.productId, productName: line.productName,
  }))), [lines]);
  // A line that sold nothing has no units to name batches for
  const batchProductOptions = useMemo(() => products.options.filter(
    (option) => lines.some((line) => line.productId === option.value && isNonZero(line.quantity))),
  [products.options, lines]);
  const lineOfProduct = (productId) => lines.find((line) => line.productId === productId);
  // A stopped customer and a product forbidden to sell aren't offered: the one already chosen stays
  const customerChoices = withoutFlagged(customers.options, 'stopped', header.customerId);
  const productChoices = withoutFlagged(products.options, 'saleForbidden', lineRow.entry.productId);
  const mayChangeDiscounts = permissions.has(SALES_CHANGE_DISCOUNTS);
  const batchOrderLabel = BATCH_ORDER_LABELS[settings?.salesBatchOrder] ?? BATCH_ORDER_LABELS.FEFO;

  // --- phase 1: the products ---

  // Its error (e.g. the warehouse gives the customer's tier no discount) is shown under the product, before OK
  const { data: pricing, error: pricingError } = useSWR(
    entersProducts ? linePricingUrl(header, lineRow.entry.productId, invoice?.id) : null,
    fetchJson);
  const existingLine = lineOfProduct(lineRow.entry.productId);
  // What the line gets without a discount typed: its own once it has sold some, else the one worked out for a new line
  const keepsItsDiscount = existingLine != null && isNonZero(existingLine.quantity);
  const discountItGets = (keepsItsDiscount ? existingLine.discountPercent : pricing?.discountPercent) ?? null;
  const productOption = products.options.find((option) => option.value === lineRow.entry.productId);
  // The typed discount as the backend reads it ("٢٥" → "25"), or the one the line gets if none (or no valid one) is typed
  const discountShown = parsePercent(lineRow.entry.discountPercent)?.toPlainString() ?? discountItGets;
  // What the line would sell once OK'd: the line's units are priced together, rounded to piasters
  const entryQuantity = checkQuantity(lineRow.entry.requestedQuantity).quantity;
  const entrySold = pricing && entryQuantity != null ? soldOf(entryQuantity, pricing) : Big(0);
  const entryUnitCost = pricing ? unitCostAt(pricing, entrySold) : null;
  const entryBelowCost = productOption?.detail != null && discountShown != null && entryUnitCost != null
    && unitPriceAt(productOption.detail, discountShown, pricing.vatPerUnit, entrySold).compareTo(entryUnitCost) < 0;
  // The average is the cost with a unit's VAT, as the discount is
  const discountHelp = pricing && `المتوسط ${formatAmount(pricing.averageDiscountPercent ?? '0')} − الشريحة `
    + `${formatAmount(pricing.tierDiscountPercent)}`
    + (pricing.minimumDiscountPercent ? ` · الحد الأدنى ${formatAmount(pricing.minimumDiscountPercent)}` : '');

  /** Sends the line, asking first about a discount under the minimum; the product stays, the rest is cleared. */
  const saveLine = async () => {
    const headerWarning = doc.isNew ? salesHeaderProblem(header) : null;
    const { errors, line } = checkLineEntry(lineRow.entry, pricing ?? null,
      existingLine?.batchedQuantity ?? null);
    lineRow.setErrors({ ...errors, header: headerWarning });
    if (headerWarning || !line) {
      return;
    }
    // Nothing to sell: its discount doesn't matter yet, so it isn't asked about
    const sellsSome = pricing == null || soldOf(line.requestedQuantity, pricing).signum() > 0;
    const question = sellsSome && underMinimumQuestion(line.discountPercent ?? discountItGets,
      pricing?.minimumDiscountPercent ?? null, products.labelOf(line.productId));
    if (question && !await confirm(question)) {
      discountRef.current?.focus();
      return;
    }
    doc.addLine(line, products.labelOf(line.productId));
    lineRow.clearKeepingProduct();
    productRef.current?.focus();
  };

  /**
   * A product's line into the entry row, to change the quantity requested (or sell what's free now, sent again as it
   * is); its discount stays unless another is typed.
   */
  const editLine = (line) => lineRow.fill({
    productId: line.productId, requestedQuantity: line.requestedQuantity, discountPercent: '',
  }, quantityRef);

  /** Deletes a product's line, with the batches named for it before going back to the products: asked first then. */
  const deleteLine = async (line) => {
    if (line.batches.length > 0 && !await confirm({
      title: `حذف ${line.productName} وتشغيلاته من الفاتورة؟`, confirmLabel: 'حذف', color: 'error',
    })) {
      return;
    }
    doc.sendToDraft(`/lines/${line.id}`, 'DELETE');
    batchRow.setEntry((previous) => (previous.productId === line.productId ? EMPTY_BATCH : previous));
  };

  // --- phase 2: the batches ---

  const {
    data: batchOptions = NO_BATCHES, error: batchOptionsError, isLoading: batchesLoading, mutate: reloadBatches,
  } = useSWR(batchesPhase ? batchOptionsUrl(batchRow.entry.productId, header.warehouseId, invoice.id) : null,
    fetchJson);

  /** The batch row's product: its units without a batch as the quantity, unless one is typed. */
  const chooseBatchProduct = (productId) => batchRow.setEntry((previous) => {
    const quantityTyped = previous.quantity !== '' && !previous.quantityFilled;
    const left = lineOfProduct(productId)?.unbatchedQuantity ?? '0';
    const filled = !quantityTyped && Big(left).signum() > 0;
    return {
      ...previous, productId, batch: null,
      ...(!quantityTyped && { quantity: filled ? left : '', quantityFilled: filled }),
    };
  });

  /** The batch row's batch; the quantity is focused next, selected, so typing replaces the one filled in. */
  const chooseBatch = (batch) => {
    batchRow.setEntry((previous) => ({ ...previous, batch }));
    if (batch) {
      batchQuantityRef.current?.focus();
      batchQuantityRef.current?.select();
    }
  };

  /** Sends the batch; the row keeps its product and is otherwise cleared at once. */
  const saveBatch = async () => {
    const invoiceLine = lineOfProduct(batchRow.entry.productId);
    const { errors, batch } = checkBatchEntry(batchRow.entry, invoiceLine);
    batchRow.setErrors(errors);
    if (!batch) {
      return;
    }
    batchRow.clearKeepingProduct();
    batchProductRef.current?.focus();
    await doc.sendToDraft(`/lines/${invoiceLine.id}/batches`, 'PUT', batch);
    // What's free of the batch changed
    await reloadBatches();
  };

  const editBatch = (row) => batchRow.fill({
    productId: row.productId, batch: { batchNumber: row.batchNumber, expiryDate: row.expiryDate },
    quantity: row.quantity, quantityFilled: false,
  }, batchQuantityRef);

  const deleteBatch = async (row) => {
    await doc.sendToDraft(`/batches/${row.id}`, 'DELETE');
    await reloadBatches();
  };

  // --- posting ---

  const shortLines = lines.filter(isShort);
  const nothingSold = hasLines && lines.every((line) => !isNonZero(line.quantity));
  const belowCostLines = lines.filter((line) => line.belowCost);
  const overCreditLimit = invoice?.overCreditLimit === true;

  /**
   * Posts once the user confirms what posting would do that they may not expect: once batches were named (in the
   * batches phase, or before going back to the products), the units without a batch get theirs chosen; lines sold
   * under their cost; and an invoice that sold nothing. The invoice is loaded again first: costs and stock may have
   * changed since it was shown (a line now under its cost shows in red, and is warned about).
   */
  const post = async () => {
    const current = await doc.reload();
    if (!current) {
      return;
    }
    const currentLines = current.lines;
    // Can't be posted now: the alerts the reloaded invoice shows say why
    if (current.overCreditLimit || currentLines.some(isShort)) {
      return;
    }
    const warnings = [];
    if (currentLines.every((line) => !isNonZero(line.quantity))) {
      warnings.push('لم يتوفر أي من الكميات المطلوبة: تُرحَّل الفاتورة بقيمة صفر ودون حركة مخزون، وتبقى الكميات المطلوبة مسجّلة');
    }
    const unbatched = batchesPhase || hasNamedBatches
      ? currentLines.filter((line) => isNonZero(line.unbatchedQuantity)) : [];
    if (unbatched.length > 0) {
      warnings.push(`لم تُحدَّد تشغيلات لكل الكميات؛ ستُختار تشغيلات الباقي تلقائياً (${batchOrderLabel}):\n`
        + listed(unbatched, (line) => formatAmount(line.unbatchedQuantity)));
    }
    const currentBelowCost = currentLines.filter((line) => line.belowCost);
    if (currentBelowCost.length > 0) {
      warnings.push('أصناف تُباع بأقل من تكلفتها:\n'
        + listed(currentBelowCost, (line) => `سعر الوحدة ${formatAmount(line.unitPrice)}، التكلفة ${formatAmount(line.unitCost)}`));
    }
    if (warnings.length > 0 && !await confirm({
      title: 'ترحيل الفاتورة؟', message: warnings.join('\n\n'), confirmLabel: 'ترحيل', color: 'success',
    })) {
      return;
    }
    doc.sendToDraft('/post', 'POST');
  };

  const postDisabled = !hasLines || overCreditLimit || shortLines.length > 0;

  // --- the document ---

  const newInvoice = () => {
    doc.openNew();
    lineRow.clear();
    batchRow.clear();
    follow(null);
  };

  const deleteThisDraft = async () => {
    if (await doc.deleteDraft(`حذف مسودة فاتورة المبيعات رقم ${invoice.id}؟`)) {
      newInvoice();
    }
  };

  const editingExistingBatch = batchRow.entry.batch != null && batchRows.some((row) =>
    row.productId === batchRow.entry.productId && row.batchNumber === batchRow.entry.batch.batchNumber
    && row.expiryDate === batchRow.entry.batch.expiryDate);

  const status = batchesPhase
    ? { label: 'مسودة · التشغيلات', color: 'info' }
    : documentStatus(invoice, { newLabel: 'جديدة', postedLabel: 'مُرحَّلة' });
  const nextStep = batchesPhase
    ? { onClick: post, disabled: postDisabled }
    : {
      label: 'إدخال التشغيلات', icon: <PlaylistAddIcon />, disabled: !hasLines, endpoint: '/batches-phase',
      onClick: () => doc.sendToDraft('/batches-phase', 'POST'),
    };
  const backToProducts = {
    key: 'products', label: 'رجوع إلى الأصناف', icon: <UndoIcon />, endpoint: '/products-phase',
    onClick: () => doc.sendToDraft('/products-phase', 'POST'),
  };
  // Shown to everyone, greyed out for a user who may not post without the batches phase
  const postDirectly = {
    key: 'post', label: 'ترحيل مباشر', onClick: post, disabled: postDisabled, endpoint: '/post',
    allowed: permissions.has(SALES_POST_WITHOUT_BATCHES),
  };
  const otherSteps = batchesPhase ? [backToProducts] : [postDirectly];

  const balanceAfter = invoice && Big(invoice.customerBalance).add(Big(invoice.total)).toPlainString();

  const lineColumnDefs = lineColumns({
    showsUnbatched: batchesPhase || hasNamedBatches, isPosted, readOnly: !entersProducts, onDelete: deleteLine,
  });
  const batchColumnDefs = batchColumns({ isPosted, onDelete: deleteBatch });

  /**
   * A scan's product into the entry row of the step: the products' (to type its quantity), or the batches' (to name a
   * batch), for a product of the invoice.
   */
  /** A product clicked in a panel's list into the entry row, with the quantity (none: '' to type), to be sent. */
  const pickedIntoEntryRow = (productId, quantity) => lineRow.fill({ ...EMPTY_LINE, productId, requestedQuantity: quantity },
    quantityRef);

  const scannedIntoEntryRow = (productId) => {
    if (!batchesPhase) {
      lineRow.fill({ ...EMPTY_LINE, productId }, quantityRef);
      return null;
    }
    if (!lineOfProduct(productId)) {
      return 'الصنف ليس في الفاتورة';
    }
    chooseBatchProduct(productId);
    batchRef.current?.focus();
    return null;
  };

  return <DocumentWindow>
    <HeaderRow wrap>
      <DocumentTitle title={invoice ? `فاتورة مبيعات رقم ${invoice.id}` : 'فاتورة مبيعات جديدة'} status={status} />
      <HeaderCombobox id={`${formId}-customer`} label="العميل" basis={220} options={customerChoices}
        value={header.customerId} disabled={!editable || hasLines} placeholder="اختر العميل…"
        onChange={(customerId) => doc.changeHeader({ customerId })} />
      <HeaderCombobox id={`${formId}-warehouse`} label="المخزن" basis={170} options={warehouses.options}
        value={header.warehouseId} disabled={!editable || hasLines}
        onChange={(warehouseId) => doc.changeHeader({ warehouseId })} />
      <DescriptionField value={header.description} disabled={!editable}
        onChange={(description) => doc.editHeader({ description })} onBlur={() => doc.saveHeader()} />
      <SalesPanelsMenu shown={shownPanels} setShown={setShownPanel} allowed={mayShowPanel} />
    </HeaderRow>

    <SalesPanels productId={followedProductId} productName={products.labelOf(followedProductId)}
      customerId={header.customerId} warehouseId={header.warehouseId} invoiceId={invoice?.id ?? null}
      invoiceProductIds={invoiceProductIds} invoiceVersion={panelsVersion} shown={shownPanels}
      setShown={setShownPanel} allowed={mayShowPanel} onPick={entersProducts ? pickedIntoEntryRow : null} />

    {invoice && !isPosted && <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
      رصيد العميل <bdi style={{ direction: 'ltr' }}>{formatAmount(invoice.customerBalance)}</bdi>
      {' · '}بعد الفاتورة <bdi style={{ direction: 'ltr' }}>{formatAmount(balanceAfter)}</bdi>
      {' · '}حد الائتمان <bdi style={{ direction: 'ltr' }}>{formatAmount(invoice.creditLimit)}</bdi>
    </Typography>}

    <DocumentAlerts loadError={doc.loadError} optionsError={customers.error ?? warehouses.error ?? products.error}
      headerWarning={lineRow.errors.header} />

    {editable && <ScanBox products={products.options} rows={isDraft && batchesPhase ? serialRows : null}
      onAdd={(lineId, serialNumber, scanned) => doc.sendToDraft(`/lines/${lineId}/serials`, 'POST',
        { serialNumber, ...scanned })}
      onProduct={scannedIntoEntryRow} />}
    {isDraft && overCreditLimit && <Alert severity="warning">
      {`رصيد العميل مع هذه الفاتورة (${formatAmount(balanceAfter)}) يتجاوز حد الائتمان `
        + `(${formatAmount(invoice.creditLimit)}): لا يمكن ترحيلها`}
    </Alert>}
    {isDraft && shortLines.length > 0 && <Alert severity="warning">
      {`المباع أكبر من المتاح للبيع الآن: ${shortLines.map((line) => line.productName).join('، ')}. `
        + (batchesPhase ? 'ارجع إلى الأصناف وأدخل الصنف مرة أخرى ليُباع المتاح، أو احذفه، قبل الترحيل'
          : 'أدخل الصنف مرة أخرى ليُباع المتاح، أو احذفه، قبل الترحيل')}
    </Alert>}
    {nothingSold && <Alert severity="info">
      {isPosted ? 'لم يتوفر أي من الكميات المطلوبة: رُحّلت الفاتورة بقيمة صفر'
        : 'لم يتوفر أي من الكميات المطلوبة: تُرحَّل الفاتورة بقيمة صفر ودون حركة مخزون'}
    </Alert>}
    {isDraft && belowCostLines.length > 0 && <Alert severity="info">
      {`تُباع بأقل من تكلفتها: ${belowCostLines.map((line) => line.productName).join('، ')}`}
    </Alert>}

    {/* Phase 1, the products: one at a time; Enter moves to the next field */}
    {entersProducts && <EntryRow fieldRefs={[productRef, quantityRef, discountRef, okRef]}>
      <ProductField productRef={productRef} options={productChoices} value={lineRow.entry.productId}
        onChange={lineRow.setField('productId', ['requestedQuantity'])}
        error={lineRow.errors.productId ?? pricingError?.message} />
      <EntryField label="الكمية المطلوبة" kind="numeric" value={lineRow.entry.requestedQuantity}
        onChange={lineRow.setField('requestedQuantity')} inputRef={quantityRef} error={lineRow.errors.requestedQuantity}
        helperText={pricing ? requestedHelp(lineRow.entry.requestedQuantity, pricing) : undefined} />
      <EntryField label={discountFieldLabel(productOption, SALES_DISCOUNT_LABEL)} kind="decimal"
        value={lineRow.entry.discountPercent}
        onChange={lineRow.setField('discountPercent')} inputRef={discountRef} disabled={!mayChangeDiscounts}
        placeholder={discountItGets == null ? undefined : formatAmount(discountItGets)} minWidth={170}
        error={lineRow.errors.discountPercent ?? (entryBelowCost ? 'تحت التكلفة' : null)}
        helperText={discountHelp || undefined} />
      <OkButton okRef={okRef} onClick={saveLine} updating={existingLine != null} />
    </EntryRow>}
    <LinesGrid rows={lines} columnDefs={lineColumnDefs} readOnly={!entersProducts} onEdit={editLine} minHeight={120}
      onFocusRow={(line) => follow(line.productId)}
      emptyText={doc.isNew ? NEW_DOCUMENT_HINT : 'أدخل أصناف الفاتورة: الصنف والكمية المطلوبة ثم OK'} />

    {/* Phase 2, optional: batches named for the products' units */}
    {showsBatches && <SideBySide>
      <Box>
        <Typography variant="subtitle2" sx={{ flexShrink: 0 }}>
          {isPosted ? 'التشغيلات المسحوبة' : 'التشغيلات'}
        </Typography>
        {isDraft && <EntryRow fieldRefs={[batchProductRef, batchRef, batchQuantityRef, batchOkRef]}>
          <ProductField productRef={batchProductRef} options={batchProductOptions} value={batchRow.entry.productId}
            onChange={chooseBatchProduct} placeholder="صنف من الفاتورة…" error={batchRow.errors.productId} />
          <BatchPicker options={batchOptions} value={batchRow.entry.batch} inputRef={batchRef}
            error={batchRow.errors.batch} loading={batchesLoading} loadError={batchOptionsError} availableLabel="متاح"
            onChange={chooseBatch}
            noOptionsText={batchRow.entry.productId == null ? 'اختر الصنف أولاً' : 'لا توجد تشغيلات متاحة لهذا الصنف'} />
          <EntryField label="الكمية" kind="numeric" value={batchRow.entry.quantity}
            onChange={(quantity) => batchRow.setEntry((previous) => ({ ...previous, quantity, quantityFilled: false }))}
            inputRef={batchQuantityRef} error={batchRow.errors.quantity} />
          <OkButton okRef={batchOkRef} onClick={saveBatch} updating={editingExistingBatch} />
        </EntryRow>}
        <LinesGrid rows={batchRows} columnDefs={batchColumnDefs} readOnly={isPosted} onEdit={editBatch} minHeight={100}
          onFocusRow={(row) => follow(row.productId)}
          emptyText={isPosted ? 'لم يُسحب شيء من المخزون'
            : `حدّد تشغيلات ما تريد من الأصناف ثم OK؛ تُختار تشغيلات الباقي عند الترحيل (${batchOrderLabel})`} />
      </Box>
      <Box>
        <SerialsSection rows={serialRows} editable={isDraft && batchesPhase}
          onAdd={(lineId, serialNumber) => doc.sendToDraft(`/lines/${lineId}/serials`, 'POST', { serialNumber })}
          onDelete={(serialId) => doc.sendToDraft(`/serials/${serialId}`, 'DELETE')} />
      </Box>
    </SideBySide>}

    {/* The packets the goods go out in: from the batches phase, and after posting as the warehouse counts again */}
    {showsBatches && (permissions.has(SAVE_PACKETS) || invoice.packets != null)
      && <PacketsFields key={invoice.id} invoiceId={invoice.id} saved={invoice} onSaved={() => doc.reload()} />}

    <DocumentActions api={doc.api} isNew={doc.isNew} isDraft={isDraft} pending={doc.pending} headerUnsaved={doc.headerUnsaved} nextStep={nextStep}
      otherSteps={otherSteps} onDeleteDraft={deleteThisDraft} onNew={newInvoice}
      onPrint={invoice ? () => openPrintout('sales-invoice', invoice.id) : undefined}>
      <Total label="التكلفة" value={invoice?.costTotal ?? null} />
      <Total label="الصافي بدون ضريبة" value={invoice?.netTotal ?? '0'} />
      <Total label="الضريبة" value={invoice?.vatTotal ?? '0'} />
      <Total label="الإجمالي" value={invoice?.total ?? '0'} strong />
    </DocumentActions>
  </DocumentWindow>;
}
