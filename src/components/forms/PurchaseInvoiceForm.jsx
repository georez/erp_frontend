'use client';

import PlaylistAddIcon from '@mui/icons-material/PlaylistAdd';
import { Box, Paper, Table, TableBody, TableCell, TableRow, TextField, Typography } from '@mui/material';
import { Big } from 'bigdecimal.js';
import { useMemo, useRef } from 'react';
import { formatExpiry } from '@/utils/expiryDates';
import { formatAmount, formatDifference, GAIN_COLOR, isNonZero, LOSS_COLOR, NUMBER_CELL } from './document/amounts';
import { useOptions, withoutFlagged } from './document/comboboxOptions';
import { DocumentActions, Total } from './document/DocumentActions';
import {
  DescriptionField, DocumentTitle, documentStatus, HeaderCombobox, HeaderRow,
} from './document/DocumentHeader';
import { DocumentAlerts, DocumentWindow, NEW_DOCUMENT_HINT, SideBySide } from './document/DocumentLayout';
import { EntryField, EntryRow, ExpiryField, OkButton, ProductField } from './document/EntryFields';
import {
  checkBatchNumber, checkBonus, checkExpiry, checkQuantity, checkRequiredDiscount, descriptionTooLong, hasErrors,
  headerProblem, missingProduct,
} from './document/entryChecks';
import { amountColumn, deleteColumn, expiryColumn, LinesGrid, textColumn } from './document/LinesGrid';
import { ProductDetailsPanel } from './document/ProductDetailsPanel';
import { PanelsMenu, ProductPanels, useShownPanels } from './document/ProductPanels';
import { ScanBox } from './document/ScanBox';
import { confirmPartlySerialized, SerialsSection } from './document/SerialsSection';
import { useDocument } from './document/useDocument';
import { useDeleteReceivedSerial } from './document/useDeleteReceivedSerial';
import { useEntryRow } from './document/useEntryRow';
import { useFollowedProduct } from './document/useFollowedProduct';
import { openPrintout } from '@/components/print/printPages';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { TextDateTimeField } from '@/components/ui/DateTimeFields';
import { PANELS } from '@/utils/productPanels';
import { decisionRows } from '@/utils/purchaseDecisions';
import { usePermissions } from '@/utils/usePermissions';
import { DEFAULT_VAT_METHOD, discountFieldLabel, purchaseDiscountLabel } from '@/utils/vatMethods';

/*
 * The purchase invoice document: stock bought from a supplier, on credit.
 *
 * 1. The header (supplier, warehouse, the supplier's invoice number and date, description) is typed in and saved as
 *    each field is left. The first product's OK creates the draft.
 * 2. Its products: the entry row sends a product, the quantity bought, a bonus (units added free, empty for none; the
 *    field shows only for a taxed product, a food supplement) and a discount off the public price (required: 0 for
 *    none). Under the supplier's VAT method (خصم ثم خصم) the discount
 *    is the whole line's, bonus and VAT included; the grid shows what a unit cost without VAT, also as a discount.
 * 3. Their batches (إدخال التشغيلات): each product's units, bonus too, split by batch number and expiry date, which
 *    must add up to its quantity and bonus before the invoice is posted. The products can still change then; a
 *    product is removed only by its own delete button, which takes its batches with it.
 * 4. Optionally, in the same step, the serials of the pieces that have one (السيريالات): at most a batch's quantity.
 *
 * A line's quantity can also be changed in the grid: a click on it edits it there (Enter saves, Escape cancels), sent
 * as the entry row's OK would. A draft made by the purchase suggestion shows, for its lines, the quantity suggested
 * and the discount's difference from the purchase discount the suggestion compared it with, coloured as the purchase
 * rule it fits now; hovering either shows the whole decision.
 *
 * Floating panels, switched on and off in the header's menu (اللوحات), show what's known of the product the page last
 * pointed at: an entry row's product, or the grid row the focus moved to. Its details (ProductDetailsPanel); the
 * unposted purchase invoices that have it, its posted purchases and sales since a date, the other faxes' offers the
 * suggestion recorded for the invoice's line of it, and what was sold and asked for of it in a period (ProductPanels).
 * Each needs its own permission.
 *
 * Posting receives the batches and posts the journal entry; what the supplier is owed is the total rounded to 2
 * decimals. A posted invoice can't change.
 */

const MAX_SUPPLIER_INVOICE_NUMBER_LENGTH = 50;
const PANEL_PERMISSIONS = Object.fromEntries(PANELS.map((panel) => [panel.key, panel.permission]));

const EMPTY_HEADER = {
  supplierId: null, warehouseId: null, supplierInvoiceNumber: '', supplierInvoiceDate: '', description: '',
};
const EMPTY_LINE = { productId: null, quantity: '', bonusQuantity: '', discountPercent: '' };
// quantityFilled: the quantity is what was left of the product to put in a batch, filled in (not typed)
const EMPTY_BATCH = { productId: null, batchNumber: '', expiryDate: '', quantity: '', quantityFilled: false };

const headerFrom = (loaded) => ({
  supplierId: loaded.supplierId,
  warehouseId: loaded.warehouseId,
  supplierInvoiceNumber: loaded.supplierInvoiceNumber ?? '',
  supplierInvoiceDate: loaded.supplierInvoiceDate ?? '',
  description: loaded.description ?? '',
});

const headerBody = (header) => ({
  supplierId: header.supplierId,
  warehouseId: header.warehouseId,
  supplierInvoiceNumber: header.supplierInvoiceNumber.trim() || null,
  supplierInvoiceDate: header.supplierInvoiceDate || null,
  description: header.description.trim() || null,
});

const supplierNumberTooLong = (header) =>
  header.supplierInvoiceNumber.trim().length > MAX_SUPPLIER_INVOICE_NUMBER_LENGTH;

/**
 * The product entry row's errors by field, and the line to send when it has none.
 *
 * @param takesBonus whether the product is taxed: only then does it come with a bonus (an exempt one's is ignored)
 */
function checkLineEntry(entry, takesBonus) {
  const quantity = checkQuantity(entry.quantity);
  const bonus = takesBonus ? checkBonus(entry.bonusQuantity) : { bonus: null };
  const discount = checkRequiredDiscount(entry.discountPercent);
  const errors = {
    productId: missingProduct(entry.productId),
    quantity: quantity.error,
    bonusQuantity: bonus.error,
    discountPercent: discount.error,
  };
  if (hasErrors(errors)) {
    return { errors, line: null };
  }
  return {
    errors,
    line: {
      productId: entry.productId, quantity: quantity.quantity, bonusQuantity: bonus.bonus,
      discountPercent: discount.discount,
    },
  };
}

/** The batch entry row's errors by field, and the batch to send when it has none. */
function checkBatchEntry(entry, invoiceLine) {
  const number = checkBatchNumber(entry.batchNumber);
  const expiry = checkExpiry(entry.expiryDate);
  const quantity = checkQuantity(entry.quantity);
  const errors = {
    productId: invoiceLine ? null : 'حدّد الصنف',
    batchNumber: number.error,
    expiryDate: expiry.error,
    quantity: quantity.error,
  };
  if (hasErrors(errors)) {
    return { errors, batch: null };
  }
  return { errors, batch: { batchNumber: number.number, expiryDate: expiry.date, quantity: quantity.quantity } };
}

/** What's left of the invoice line's units (quantity and bonus) to put in a batch (zero when none). */
const unitsLeftToBatch = (invoiceLine) => (invoiceLine
  ? Big(invoiceLine.units).subtract(Big(invoiceLine.batchedQuantity))
  : Big(0));

const batchedColumn = {
  field: 'batchedQuantity', headerName: 'في التشغيلات', flex: 1, minWidth: 95,
  valueFormatter: ({ value }) => formatAmount(value),
  cellStyle: ({ data }) => {
    const complete = data.batchedQuantity === data.units;
    return { ...NUMBER_CELL, color: complete ? GAIN_COLOR : LOSS_COLOR };
  },
};

/** What the purchase suggestion decided for the line, row by row (utils/purchaseDecisions): the columns' tooltip. */
function DecisionTooltip({ data }) {
  return <Paper elevation={6} sx={{ p: 1, maxWidth: 520 }}>
    <Table size="small">
      <TableBody>
        {decisionRows(data).map(([label, text]) => <TableRow key={label}>
          <TableCell sx={{ fontWeight: 'bold', whiteSpace: 'nowrap', py: 0.25 }}>{label}</TableCell>
          <TableCell sx={{ py: 0.25 }}>{text}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </Paper>;
}

// Shown over a line that has a decision; nothing over one typed in
const decisionTooltip = {
  tooltipComponent: DecisionTooltip,
  tooltipValueGetter: ({ data }) => (data?.decision ? data.decision.suggestedQuantity : undefined),
};

/** The quantity, which a click edits in place on an unposted invoice (onChange: the line and the text typed). */
const quantityColumn = (editable, onChange) => ({
  ...amountColumn('quantity', 'الكمية', 85),
  editable,
  singleClickEdit: true,
  cellEditor: 'agTextCellEditor',
  // Sent rather than set: the row changes when the saved invoice comes back
  valueSetter: ({ data, newValue }) => {
    onChange(data, newValue);
    return false;
  },
  cellStyle: editable ? { ...NUMBER_CELL, textDecoration: 'underline dotted' } : NUMBER_CELL,
  tooltipValueGetter: editable ? () => 'اضغط لتعديل الكمية' : undefined,
});

/** What the purchase suggestion said to buy, apart from the quantity chosen. */
const suggestedColumn = {
  ...amountColumn('suggestedQuantity', 'الكمية المقترحة', 90),
  valueGetter: ({ data }) => data?.decision?.suggestedQuantity,
  ...decisionTooltip,
};

/**
 * The line's discount less the purchase discount the suggestion compared it with, in percentage points, in the colour
 * of the rule it fits now; "لم يُشترَ" for a product never bought then.
 */
const discountDifferenceColumn = {
  field: 'discountDifference', headerName: 'فرق الخصم عن خصم الشراء', flex: 1, minWidth: 110,
  valueFormatter: ({ data, value }) => (data?.decision && value == null ? 'لم يُشترَ' : formatDifference(value)),
  cellStyle: ({ data }) => ({
    ...NUMBER_CELL, ...(data?.differenceColor && { backgroundColor: data.differenceColor, color: '#000' }),
  }),
  ...decisionTooltip,
};

const lineColumns = ({ batchesPhase, isPosted, onDelete, discountLabel, onQuantity, withDecisions }) => [
  textColumn('productName', 'الصنف', { flex: 2, minWidth: 140 }),
  quantityColumn(!isPosted, onQuantity),
  ...(withDecisions ? [suggestedColumn] : []),
  amountColumn('bonusQuantity', 'البونص', 90),
  ...(batchesPhase ? [batchedColumn] : []),
  amountColumn('publicPrice', 'سعر الجمهور', 85),
  amountColumn('discountPercent', discountLabel, 120),
  ...(withDecisions ? [discountDifferenceColumn] : []),
  amountColumn('netAmount', 'الصافي بدون ضريبة', 110),
  amountColumn('vatPercent', 'الضريبة %', 100),
  amountColumn('vatAmount', 'الضريبة', 85),
  amountColumn('unitCost', 'تكلفة الوحدة بدون ضريبة', 120),
  amountColumn('costDiscountPercent', 'خصم التكلفة بدون ضريبة %', 120),
  ...deleteColumn(isPosted, onDelete),
];

const batchColumns = ({ isPosted, onDelete }) => [
  textColumn('productName', 'الصنف', { flex: 2, minWidth: 140 }),
  textColumn('batchNumber', 'التشغيلة'),
  expiryColumn(),
  amountColumn('quantity', 'الكمية', 85),
  ...deleteColumn(isPosted, onDelete, (row) => `${row.productName} ${row.batchNumber}`),
];

export default function PurchaseInvoiceForm({ formId, formTitle, invoiceId }) {
  const suppliers = useOptions('suppliers');
  const warehouses = useOptions('warehouses');
  const products = useOptions('products');
  const confirm = useConfirm();
  const doc = useDocument({
    api: '/api/purchase-invoices', documentId: invoiceId, formId, formTitle, page: '/dashboard/purchase-invoice',
    idParam: 'invoiceId', emptyHeader: EMPTY_HEADER, headerFrom, headerBody,
    headerTooLong: (typed) => descriptionTooLong(typed) || supplierNumberTooLong(typed),
  });
  const deleteSerial = useDeleteReceivedSerial(doc);
  const { document: invoice, header, editable, isDraft, isPosted } = doc;
  const lineRow = useEntryRow(EMPTY_LINE);
  const batchRow = useEntryRow(EMPTY_BATCH);
  // The side panel's product: the entry rows' or the grids' last pointed at
  const [followedProductId, follow] = useFollowedProduct([lineRow.entry.productId, batchRow.entry.productId]);
  const [shownPanels, setShownPanel] = useShownPanels();
  const permissions = usePermissions();
  const mayShowPanel = (key) => permissions.has(PANEL_PERMISSIONS[key]);

  const productRef = useRef(null);
  const quantityRef = useRef(null);
  const bonusRef = useRef(null);
  const discountRef = useRef(null);
  const okRef = useRef(null);
  const batchProductRef = useRef(null);
  const batchNumberRef = useRef(null);
  const batchExpiryRef = useRef(null);
  const batchQuantityRef = useRef(null);
  const batchOkRef = useRef(null);

  const lines = useMemo(() => invoice?.lines ?? [], [invoice]);
  // What the panels showing the open invoice ask again on: its status and its line of the followed product
  const followedLine = lines.find((line) => line.productId === followedProductId);
  const panelsVersion = [invoice?.status, followedLine?.quantity, followedLine?.bonusQuantity,
    followedLine?.discountPercent].join('|');
  const batchesPhase = invoice != null && invoice.status !== 'DRAFT';
  const batchRows = useMemo(() => lines.flatMap((line) => line.batches.map((batch) => ({
    ...batch, lineId: line.id, productId: line.productId, productName: line.productName,
  }))), [lines]);
  // The batches as the serials section's rows
  const serialRows = useMemo(() => batchRows.map((row) => ({ ...row, rowId: row.id })), [batchRows]);

  /** Posts once the user confirms bringing in products partly with serials, when there are some. */
  const post = async () => {
    if (await confirmPartlySerialized(confirm, serialRows, 'ترحيل الفاتورة؟', products.options)) {
      doc.sendToDraft('/post', 'POST');
    }
  };
  const batchesIncomplete = lines.some((line) => line.batchedQuantity !== line.units);
  // The discount's meaning follows the supplier's VAT method: a new invoice's supplier has the default one
  const discountLabel = purchaseDiscountLabel(invoice ? invoice.vatMethod : DEFAULT_VAT_METHOD);
  // The batch row's products: the invoice's, with their barcodes for a scanner
  const batchProductOptions = useMemo(() => products.options.filter(
    (option) => lines.some((line) => line.productId === option.value)), [products.options, lines]);
  const lineOfProduct = (productId) => lines.find((line) => line.productId === productId);
  // A stopped supplier and a product forbidden to buy aren't offered: the one already chosen stays
  const supplierChoices = withoutFlagged(suppliers.options, 'stopped', header.supplierId);
  const productChoices = withoutFlagged(products.options, 'purchaseForbidden', lineRow.entry.productId);
  // Only a taxed product (a food supplement) comes with a bonus: the field shows for it alone. An exempt product's
  // discount is plain (no bonus or VAT in it)
  const chosenProduct = products.options.find((option) => option.value === lineRow.entry.productId);
  const takesBonus = chosenProduct?.taxed === true;

  // --- phase 1: the products ---

  /** Sends the line; the product stays chosen, the rest is cleared at once. */
  const saveLine = () => {
    const headerWarning = doc.isNew ? headerProblem(header, { needsSupplier: true }) : null;
    const { errors, line } = checkLineEntry(lineRow.entry, takesBonus);
    lineRow.setErrors({ ...errors, header: headerWarning });
    if (headerWarning || !line) {
      return;
    }
    doc.addLine(line, products.labelOf(line.productId));
    lineRow.clearKeepingProduct();
    productRef.current?.focus();
  };

  /** A product's line into the entry row, to change it; OK then replaces it (its batches stay). */
  const editLine = (line) => lineRow.fill({
    productId: line.productId, quantity: line.quantity,
    bonusQuantity: line.bonusQuantity === '0' ? '' : line.bonusQuantity, discountPercent: line.discountPercent,
  }, quantityRef);

  /**
   * A quantity typed in the grid: sent as the entry row's OK would, the line's bonus and discount unchanged; why it's
   * refused shown as a toast, like a queued line's.
   */
  const changeQuantity = (line, typed) => {
    const { quantity, error } = checkQuantity(String(typed ?? ''));
    if (error) {
      doc.showError(error, line.productName);
      return;
    }
    if (quantity === line.quantity) {
      return;
    }
    doc.addLine({
      productId: line.productId, quantity,
      bonusQuantity: line.bonusQuantity === '0' ? null : line.bonusQuantity, discountPercent: line.discountPercent,
    }, line.productName);
  };

  /** Deletes a product's line, with its batches: asked first when it has some. */
  const deleteLine = async (line) => {
    if (line.batches.length > 0 && !await confirm({
      title: `حذف ${line.productName} وتشغيلاته من الفاتورة؟`, confirmLabel: 'حذف', color: 'error',
    })) {
      return;
    }
    doc.sendToDraft(`/lines/${line.id}`, 'DELETE');
    // Its batches go with it: the batch row can't be one of them any more
    batchRow.setEntry((previous) => {
      if (previous.productId !== line.productId) {
        return previous;
      }
      const clearedQuantity = previous.quantityFilled ? { quantity: '', quantityFilled: false } : {};
      return { ...previous, productId: null, ...clearedQuantity };
    });
  };

  // --- phase 2: the batches ---

  /** A typed quantity is the user's own; a filled-in one is replaced when another product is chosen. */
  const setBatchField = (field) => (value) => batchRow.setEntry((previous) => ({
    ...previous, [field]: value, ...(field === 'quantity' && { quantityFilled: false }),
  }));

  /**
   * The batch row's product: its line, and its units not in a batch yet as the quantity when none is typed (also
   * replacing what another product left, filled in as type-ahead passed it on the way to this one).
   */
  const chooseBatchProduct = (productId) => batchRow.setEntry((previous) => {
    const quantityTyped = previous.quantity !== '' && !previous.quantityFilled;
    if (quantityTyped) {
      return { ...previous, productId };
    }
    const left = unitsLeftToBatch(lineOfProduct(productId));
    const filled = left.signum() > 0;
    return { ...previous, productId, quantity: filled ? left.toPlainString() : '', quantityFilled: filled };
  });

  /** Sends the batch; the row keeps its product and is otherwise cleared at once. */
  const saveBatch = () => {
    const invoiceLine = lineOfProduct(batchRow.entry.productId);
    const { errors, batch } = checkBatchEntry(batchRow.entry, invoiceLine);
    batchRow.setErrors(errors);
    if (!batch) {
      return;
    }
    doc.sendToDraft(`/lines/${invoiceLine.id}/batches`, 'PUT', batch);
    // Back to the product, like the other entry rows: Enter moves on to its next batch, typing picks another
    batchRow.clearKeepingProduct();
    batchProductRef.current?.focus();
  };

  const editBatch = (row) => batchRow.fill({
    productId: row.productId, batchNumber: row.batchNumber, expiryDate: formatExpiry(row.expiryDate),
    quantity: row.quantity, quantityFilled: false,
  }, batchQuantityRef);

  // --- the document ---

  const newInvoice = () => {
    doc.openNew();
    lineRow.clear();
    batchRow.clear();
    follow(null);
  };

  const deleteThisDraft = async () => {
    if (await doc.deleteDraft(`حذف مسودة فاتورة المشتريات رقم ${invoice.id}؟`)) {
      newInvoice();
    }
  };

  const editingExistingLine = lineRow.entry.productId != null && lineOfProduct(lineRow.entry.productId) != null;
  const editingExistingBatch = batchRows.some((row) => row.productId === batchRow.entry.productId
    && row.batchNumber === batchRow.entry.batchNumber.trim().toUpperCase()
    && formatExpiry(row.expiryDate) === batchRow.entry.expiryDate);

  const status = invoice?.status === 'BATCHES'
    ? { label: 'مسودة · التشغيلات', color: 'info' }
    : documentStatus(invoice, { newLabel: 'جديدة', postedLabel: 'مُرحَّلة' });
  const nextStep = batchesPhase
    ? { onClick: post, disabled: lines.length === 0 || batchesIncomplete }
    : {
      label: 'إدخال التشغيلات', icon: <PlaylistAddIcon />, disabled: lines.length === 0, endpoint: '/batches-phase',
      onClick: () => doc.sendToDraft('/batches-phase', 'POST'),
    };

  const lineColumnDefs = lineColumns({
    batchesPhase, isPosted, onDelete: deleteLine, discountLabel, onQuantity: changeQuantity,
    withDecisions: lines.some((line) => line.decision != null),
  });
  const batchColumnDefs = batchColumns({
    isPosted, onDelete: (row) => doc.sendToDraft(`/batches/${row.id}`, 'DELETE'),
  });

  /**
   * A scan's product into the entry row of the step: the products' (to type its quantity), or the batches' (with a
   * pack's lot and expiry), for a product of the invoice.
   */
  const scannedIntoEntryRow = (productId, pack) => {
    if (!batchesPhase) {
      lineRow.fill({ ...EMPTY_LINE, productId }, quantityRef);
      return null;
    }
    if (!lineOfProduct(productId)) {
      return 'الصنف ليس في الفاتورة';
    }
    chooseBatchProduct(productId);
    batchRow.setEntry((previous) => ({
      ...previous, batchNumber: pack?.batchNumber ?? '', expiryDate: formatExpiry(pack?.expiryDate),
    }));
    (pack ? batchQuantityRef : batchNumberRef).current?.focus();
    return null;
  };

  return <DocumentWindow>
    <HeaderRow wrap>
      <DocumentTitle title={invoice ? `فاتورة مشتريات رقم ${invoice.id}` : 'فاتورة مشتريات جديدة'} status={status} />
      <HeaderCombobox id={`${formId}-supplier`} label="المورد" basis={220} options={supplierChoices}
        value={header.supplierId} disabled={!editable} placeholder="اختر المورد…"
        onChange={(supplierId) => doc.changeHeader({ supplierId })} />
      <HeaderCombobox id={`${formId}-warehouse`} label="المخزن" basis={170} options={warehouses.options}
        value={header.warehouseId} disabled={!editable} onChange={(warehouseId) => doc.changeHeader({ warehouseId })} />
      <TextField size="small" label="رقم فاتورة المورد" value={header.supplierInvoiceNumber} disabled={!editable}
        sx={{ flex: '1 1 120px', minWidth: 110 }} error={supplierNumberTooLong(header)}
        slotProps={{ htmlInput: { dir: 'ltr' } }}
        onChange={(event) => doc.editHeader({ supplierInvoiceNumber: event.target.value })}
        onBlur={() => doc.saveHeader()} />
      <TextDateTimeField kind="date" label="تاريخ فاتورة المورد" value={header.supplierInvoiceDate}
        disabled={!editable} sx={{ flex: '0 0 210px' }}
        onChange={(supplierInvoiceDate) => doc.editHeader({ supplierInvoiceDate })}
        onIncompleteChange={(incomplete) => doc.setFieldIncomplete('supplierInvoiceDate', incomplete)}
        onAccept={(supplierInvoiceDate) => doc.changeHeader({ supplierInvoiceDate })}
        onBlur={() => doc.saveHeader()} />
      <DescriptionField value={header.description} disabled={!editable}
        onChange={(description) => doc.editHeader({ description })} onBlur={() => doc.saveHeader()} />
      <PanelsMenu shown={shownPanels} setShown={setShownPanel} allowed={mayShowPanel} />
    </HeaderRow>

    {mayShowPanel('details') && <ProductDetailsPanel productId={followedProductId} supplierId={header.supplierId}
      warehouseId={header.warehouseId} shown={shownPanels.details} onHide={() => setShownPanel('details', false)} />}
    <ProductPanels productId={followedProductId} productName={products.labelOf(followedProductId)}
      invoiceId={invoice?.id ?? null} invoiceVersion={panelsVersion} warehouseId={header.warehouseId}
      shown={shownPanels} setShown={setShownPanel} allowed={mayShowPanel} />

    <DocumentAlerts loadError={doc.loadError} optionsError={suppliers.error ?? warehouses.error ?? products.error}
      headerWarning={lineRow.errors.header} />

    {editable && <ScanBox products={products.options} rows={batchesPhase ? serialRows : null}
      onScanPiece={(productId, piece) => doc.sendToDraft('/scanned-pieces', 'POST', { productId, ...piece })}
      onProduct={scannedIntoEntryRow} />}

    {/* Phase 1, the products: one at a time; Enter moves to the next field */}
    {editable && <EntryRow
      fieldRefs={[productRef, quantityRef, ...(takesBonus ? [bonusRef] : []), discountRef, okRef]}>
      <ProductField productRef={productRef} options={productChoices} value={lineRow.entry.productId}
        onChange={lineRow.setField('productId')} error={lineRow.errors.productId} />
      <EntryField label="الكمية" kind="numeric" value={lineRow.entry.quantity} onChange={lineRow.setField('quantity')}
        inputRef={quantityRef} error={lineRow.errors.quantity} />
      {takesBonus && <EntryField label="البونص" kind="numeric" value={lineRow.entry.bonusQuantity}
        onChange={lineRow.setField('bonusQuantity')} inputRef={bonusRef} error={lineRow.errors.bonusQuantity}
        minWidth={70} />}
      <EntryField label={discountFieldLabel(chosenProduct, discountLabel)} kind="decimal"
        value={lineRow.entry.discountPercent}
        onChange={lineRow.setField('discountPercent')} inputRef={discountRef} error={lineRow.errors.discountPercent}
        minWidth={190} />
      <OkButton okRef={okRef} onClick={saveLine} updating={editingExistingLine} />
    </EntryRow>}
    <LinesGrid rows={lines} columnDefs={lineColumnDefs} readOnly={isPosted} onEdit={editLine} minHeight={120}
      onFocusRow={(line) => follow(line.productId)}
      emptyText={doc.isNew ? NEW_DOCUMENT_HINT
        : 'أدخل أصناف الفاتورة: الصنف والكمية والبونص والخصم ثم OK؛ ثم انتقل إلى إدخال التشغيلات'} />

    {/* Phase 2, their batches, once the products are entered */}
    {batchesPhase && <SideBySide>
      <Box>
        <Typography variant="subtitle2" sx={{ flexShrink: 0 }}>التشغيلات</Typography>
        {isDraft && <EntryRow fieldRefs={[batchProductRef, batchNumberRef, batchExpiryRef, batchQuantityRef, batchOkRef]}>
          <ProductField productRef={batchProductRef} options={batchProductOptions} value={batchRow.entry.productId}
            onChange={chooseBatchProduct} placeholder="صنف من الفاتورة…" error={batchRow.errors.productId} />
          <EntryField label="التشغيلة" kind="batch" value={batchRow.entry.batchNumber}
            onChange={setBatchField('batchNumber')} inputRef={batchNumberRef} error={batchRow.errors.batchNumber}
            minWidth={100} />
          <ExpiryField value={batchRow.entry.expiryDate} onChange={setBatchField('expiryDate')}
            inputRef={batchExpiryRef} error={batchRow.errors.expiryDate} />
          <EntryField label="الكمية" kind="numeric" value={batchRow.entry.quantity} onChange={setBatchField('quantity')}
            inputRef={batchQuantityRef} error={batchRow.errors.quantity} />
          <OkButton okRef={batchOkRef} onClick={saveBatch} updating={editingExistingBatch} />
        </EntryRow>}
        <LinesGrid rows={batchRows} columnDefs={batchColumnDefs} readOnly={isPosted} onEdit={editBatch} minHeight={120}
          onFocusRow={(row) => follow(row.productId)}
          emptyText="أدخل تشغيلات كل صنف: الصنف والتشغيلة والصلاحية والكمية ثم OK" />
      </Box>
      <Box>
        <SerialsSection rows={serialRows} editable={isDraft}
          onAdd={(batchId, serialNumber) => doc.sendToDraft(`/batches/${batchId}/serials`, 'POST', { serialNumber })}
          onDelete={deleteSerial} />
      </Box>
    </SideBySide>}

    <DocumentActions api={doc.api} isNew={doc.isNew} isDraft={isDraft} pending={doc.pending} headerUnsaved={doc.headerUnsaved} nextStep={nextStep}
      onDeleteDraft={deleteThisDraft} onNew={newInvoice}
      onPrint={invoice ? () => openPrintout('purchase-invoice', invoice.id) : undefined}>
      <Total label="الصافي بدون ضريبة" value={invoice?.netTotal ?? '0'} />
      <Total label="الضريبة" value={invoice?.vatTotal ?? '0'} />
      {invoice && isNonZero(invoice.roundingDifference) &&
        <Total label="فرق التقريب" value={invoice.roundingDifference} />}
      <Total label="الإجمالي" value={invoice?.total ?? '0'} strong />
    </DocumentActions>
  </DocumentWindow>;
}
