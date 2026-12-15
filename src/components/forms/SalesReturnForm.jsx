'use client';

import { TextField } from '@mui/material';
import useSWR from 'swr';
import { useMemo, useRef, useState } from 'react';
import { parseWholeUnits } from '@/utils/decimals';
import { formatExpiry } from '@/utils/expiryDates';
import { fetchJson } from '@/utils/fetchJson';
import { SALES_CHANGE_DISCOUNTS, usePermissions } from '@/utils/usePermissions';
import { formatAmount, isNonZero, LOSS_COLOR, NUMBER_CELL } from './document/amounts';
import { useOptions } from './document/comboboxOptions';
import { DocumentActions, Total } from './document/DocumentActions';
import {
  DescriptionField, DocumentTitle, documentStatus, HeaderCombobox, HeaderRow,
} from './document/DocumentHeader';
import { DocumentAlerts, DocumentWindow, NEW_DOCUMENT_HINT } from './document/DocumentLayout';
import { BatchPicker, EntryField, EntryRow, ExpiryField, OkButton, ProductField } from './document/EntryFields';
import {
  checkBatchNumber, checkExpiry, checkOptionalDiscount, checkQuantity, checkRequiredDiscount, hasErrors, headerProblem,
  missingProduct, underMinimumQuestion,
} from './document/entryChecks';
import { amountColumn, deleteColumn, expiryColumn, LinesGrid, textColumn } from './document/LinesGrid';
import {
  missingReasons, NO_REASONS, ReasonsPicker, reasonIdsOf, reasonsColumn, WholeInvoiceButton,
} from './document/ReturnReasons';
import { ScanBox } from './document/ScanBox';
import { confirmPartlySerialized, SerialsSection } from './document/SerialsSection';
import { useDocument } from './document/useDocument';
import { useDeleteReceivedSerial } from './document/useDeleteReceivedSerial';
import { useEntryRow } from './document/useEntryRow';
import { openPrintout } from '@/components/print/printPages';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { discountFieldLabel, SALES_DISCOUNT_LABEL } from '@/utils/vatMethods';

/*
 * The sales return document: stock a customer sends back.
 *
 * The header is typed in and saved as each field is left. A return may name the posted sales invoice the goods were
 * sold on: when its number is left, the customer and warehouse become the invoice's, the products and batches to
 * choose from are those the invoice took (with what's left to bring back), and each unit is credited at the invoice's
 * amounts and comes back at its cost on the invoice. Without one, a line names its batch (number and expiry date) and
 * is credited at the discount a sale would get (another only for a user who may change discounts; either is asked
 * about first when it's under the product's minimum); its goods come back at the cost entered as a discount off the
 * public price, which every line must have (the warehouse's average is shown as a hint). Both discounts include the VAT,
 * as a sale's (خصم ثم خصم): the goods come back at the cost less the VAT a unit carries, shown again as a discount.
 *
 * Optionally, the serials of a line's pieces that have one (السيريالات), at most its quantity: against an invoice, ones
 * it sold from that batch; without one, new serials or ones coming back into their own batch.
 *
 * Each line gives why it came back: one reason or more from the shared list. Against an invoice, "إرجاع الفاتورة كاملة"
 * fills the return with everything left of the invoice, each line with the reasons chosen.
 *
 * Once the return has lines, its customer, warehouse and invoice stay. Posting puts the goods back into their batches
 * and credits the customer with the total (rounded to 2 decimals).
 */

const EMPTY_HEADER = { customerId: null, warehouseId: null, salesInvoiceId: null, description: '' };
// batch: against an invoice, one of its batches ({ batchNumber, expiryDate, available }); batchNumber and expiryDate:
// without one, typed
const EMPTY_ENTRY = {
  productId: null, batch: null, batchNumber: '', expiryDate: '', quantity: '', discountPercent: '',
  costDiscountPercent: '', reasonIds: NO_REASONS,
};
const NO_BATCHES = [];

const headerFrom = (loaded) => ({
  customerId: loaded.customerId,
  warehouseId: loaded.warehouseId,
  salesInvoiceId: loaded.salesInvoiceId ?? null,
  description: loaded.description ?? '',
});

const headerBody = (header) => ({
  customerId: header.customerId,
  warehouseId: header.warehouseId,
  salesInvoiceId: header.salesInvoiceId ?? null,
  description: header.description.trim() || null,
});

const invoiceUrl = (id) => `/api/sales-invoices/${id}`;

/** What a new return's header lacks for its first line: the customer, then what every document needs. */
const returnHeaderProblem = (header) => (header.customerId == null ? 'حدّد العميل أولاً' : headerProblem(header));

/** The posted invoice with the number typed: { invoice }, or { error } (not a number, not found, not posted). */
async function loadPostedInvoice(text) {
  const id = parseWholeUnits(text);
  if (id == null) {
    return { error: `رقم فاتورة المبيعات غير صحيح: ${text}` };
  }
  let invoice;
  try {
    invoice = await fetchJson(invoiceUrl(id));
  } catch (loadError) {
    return { error: loadError.message };
  }
  if (invoice.status !== 'POSTED') {
    return { error: `فاتورة المبيعات رقم ${invoice.id} غير مُرحَّلة: المرتجع يكون من فاتورة مُرحَّلة` };
  }
  return { invoice };
}

/** Without an invoice: the discount a sale would give the entry row's product, and the warehouse's average. */
function linePricingUrl(header, productId) {
  if (productId == null || header.customerId == null || header.warehouseId == null) {
    return null;
  }
  const params = new URLSearchParams({ customerId: header.customerId, warehouseId: header.warehouseId, productId });
  return `/api/sales-invoices/line-pricing?${params}`;
}

/** Against an invoice: the batches it took the product from, with what's left to bring back. */
function batchOptionsUrl(invoiceId, productId) {
  if (invoiceId == null || productId == null) {
    return null;
  }
  return `/api/sales-returns/batch-options?${new URLSearchParams({ invoiceId, productId })}`;
}

/** The entry row's errors by field, and the line to send when it has none. */
function checkEntry(entry, againstInvoice) {
  const quantity = checkQuantity(entry.quantity);
  const errors = {
    productId: missingProduct(entry.productId), quantity: quantity.error, reasonIds: missingReasons(entry.reasonIds),
  };
  if (againstInvoice) {
    errors.batch = entry.batch == null ? 'اختر التشغيلة' : null;
    if (hasErrors(errors)) {
      return { errors, line: null };
    }
    return {
      errors,
      line: {
        productId: entry.productId, batchNumber: entry.batch.batchNumber, expiryDate: entry.batch.expiryDate,
        quantity: quantity.quantity, discountPercent: null, costDiscountPercent: null, reasonIds: entry.reasonIds,
      },
    };
  }
  const number = checkBatchNumber(entry.batchNumber);
  const expiry = checkExpiry(entry.expiryDate);
  const discount = checkOptionalDiscount(entry.discountPercent);
  const costDiscount = checkRequiredDiscount(entry.costDiscountPercent);
  Object.assign(errors, {
    batchNumber: number.error, expiryDate: expiry.error, discountPercent: discount.error,
    costDiscountPercent: costDiscount.error,
  });
  if (hasErrors(errors)) {
    return { errors, line: null };
  }
  return {
    errors,
    line: {
      productId: entry.productId, batchNumber: number.number, expiryDate: expiry.date, quantity: quantity.quantity,
      discountPercent: discount.discount, costDiscountPercent: costDiscount.discount, reasonIds: entry.reasonIds,
    },
  };
}

/** What the goods cost; unknown (posting refuses it) for a line saved without its cost, before it was required. */
const stockValueColumn = {
  ...amountColumn('stockValue', 'التكلفة بدون ضريبة', 110),
  valueFormatter: ({ value }) => (value == null ? 'غير معروفة' : formatAmount(value)),
  cellStyle: ({ value }) => ({ ...NUMBER_CELL, color: value == null ? LOSS_COLOR : 'inherit' }),
};

const gridColumns = ({ againstInvoice, isPosted, onDelete }) => [
  textColumn('productName', 'الصنف', { flex: 2, minWidth: 140 }),
  textColumn('batchNumber', 'التشغيلة'),
  expiryColumn(),
  amountColumn('quantity', 'الكمية', 80),
  amountColumn('publicPrice', 'السعر', 80),
  amountColumn('discountPercent', SALES_DISCOUNT_LABEL, 110),
  amountColumn('netAmount', 'الصافي بدون ضريبة', 110),
  amountColumn('vatPercent', 'الضريبة %', 80),
  amountColumn('vatAmount', 'الضريبة', 85),
  ...(againstInvoice ? [] : [amountColumn('costDiscountPercent', 'خصم التكلفة شامل الضريبة %', 120)]),
  stockValueColumn,
  amountColumn('costDiscountWithoutVatPercent', 'خصم التكلفة بدون ضريبة %', 120),
  reasonsColumn(),
  ...deleteColumn(isPosted, onDelete, (row) => `${row.productName} ${row.batchNumber}`),
];

export default function SalesReturnForm({ formId, formTitle, returnId }) {
  const customers = useOptions('customers');
  const warehouses = useOptions('warehouses');
  const products = useOptions('products');
  const reasons = useOptions('return_reasons');
  const permissions = usePermissions();
  const confirm = useConfirm();
  const doc = useDocument({
    api: '/api/sales-returns', documentId: returnId, formId, formTitle, page: '/dashboard/sales-return',
    idParam: 'returnId', emptyHeader: EMPTY_HEADER, headerFrom, headerBody,
  });
  const deleteSerial = useDeleteReceivedSerial(doc);
  const { document: salesReturn, header, editable, isDraft, isPosted } = doc;
  const entryRow = useEntryRow(EMPTY_ENTRY);
  const { entry, setEntry, setField } = entryRow;

  const productRef = useRef(null);
  const batchRef = useRef(null);
  const expiryRef = useRef(null);
  const quantityRef = useRef(null);
  const discountRef = useRef(null);
  const costDiscountRef = useRef(null);
  const reasonsRef = useRef(null);
  const okRef = useRef(null);

  const lines = useMemo(() => salesReturn?.lines ?? [], [salesReturn]);
  // Each line is a batch: the serials section's rows
  const serialRows = useMemo(() => lines.map((line) => ({ ...line, rowId: line.id })), [lines]);
  const hasLines = lines.length > 0;
  const mayChangeDiscounts = permissions.has(SALES_CHANGE_DISCOUNTS);

  // --- the invoice the goods were sold on ---

  const invoiceId = header.salesInvoiceId;
  const againstInvoice = invoiceId != null;
  const { data: invoice } = useSWR(againstInvoice ? invoiceUrl(invoiceId) : null, fetchJson);
  // Against an invoice, the products it sold some of
  const productOptions = useMemo(() => (againstInvoice
    ? products.options.filter((option) => invoice?.lines.some((line) => line.productId === option.value
      && isNonZero(line.quantity)))
    : products.options), [againstInvoice, invoice, products.options]);
  // An exempt product's discounts hold no VAT: their fields are named plainly
  const chosenProduct = products.options.find((option) => option.value === entry.productId);

  // The invoice number as typed, until the field is left; then the header's invoice is shown
  const [typedInvoice, setTypedInvoice] = useState(null);
  const headerInvoiceText = invoiceId == null ? '' : String(invoiceId);
  const invoiceText = typedInvoice ?? headerInvoiceText;

  /**
   * The invoice field left: a posted invoice's number makes the return against it, with its customer and warehouse;
   * an empty field makes it against none. Anything else is refused and the field shows the header's again.
   */
  const enterInvoice = async () => {
    const text = invoiceText.trim();
    setTypedInvoice(null);
    if (text === headerInvoiceText) {
      return;
    }
    if (text === '') {
      doc.changeHeader({ salesInvoiceId: null });
      return;
    }
    const { invoice: entered, error } = await loadPostedInvoice(text);
    if (error) {
      doc.showError(error);
      return;
    }
    setEntry(EMPTY_ENTRY);
    doc.changeHeader({ salesInvoiceId: entered.id, customerId: entered.customerId, warehouseId: entered.warehouseId });
  };

  // --- the entry row ---

  const {
    data: batchOptions = NO_BATCHES, error: batchOptionsError, isLoading: batchesLoading, mutate: reloadBatches,
  } = useSWR(editable && againstInvoice ? batchOptionsUrl(invoiceId, entry.productId) : null, fetchJson);
  // Its error (e.g. the warehouse gives the customer's tier no discount) is shown under the product, before OK
  const { data: pricing, error: pricingError, mutate: reloadPricing } = useSWR(
    editable && !againstInvoice ? linePricingUrl(header, entry.productId) : null,
    fetchJson);
  const entryBatchNumber = (againstInvoice ? entry.batch?.batchNumber : entry.batchNumber.trim().toUpperCase()) ?? '';
  const existingLine = lines.find((line) => line.productId === entry.productId && line.batchNumber === entryBatchNumber
    && formatExpiry(line.expiryDate) === (againstInvoice ? formatExpiry(entry.batch?.expiryDate) : entry.expiryDate));
  const discountItGets = existingLine?.discountPercent ?? pricing?.discountPercent ?? null;

  /**
   * Sends the line, asking first about a discount under the minimum; the row is cleared at once, but for the
   * product, so the next one can be typed. Without an invoice, OK pressed before the line's pricing came waits for it,
   * so the minimum is known (none when it can't be had: its error is shown under the product).
   */
  const saveEntry = async () => {
    const headerWarning = doc.isNew ? returnHeaderProblem(header) : null;
    const { errors, line } = checkEntry(entry, againstInvoice);
    entryRow.setErrors({ ...errors, header: headerWarning });
    if (headerWarning || !line) {
      return;
    }
    const linePricing = againstInvoice ? null
      : pricing ?? (pricingError ? null : await reloadPricing().catch(() => null)) ?? null;
    const question = underMinimumQuestion(line.discountPercent ?? existingLine?.discountPercent
      ?? linePricing?.discountPercent ?? null, linePricing?.minimumDiscountPercent ?? null,
      products.labelOf(line.productId));
    if (question && !await confirm(question)) {
      discountRef.current?.focus();
      return;
    }
    doc.addLine(line, products.labelOf(line.productId));
    entryRow.clearKeepingProduct();
    productRef.current?.focus();
  };

  /** Fills the return with what's left of its invoice, each line with the reasons; a new one is created first. */
  const fillWholeInvoice = (reasonIds) => {
    const headerWarning = doc.isNew ? returnHeaderProblem(header) : null;
    entryRow.setErrors({ header: headerWarning });
    if (!headerWarning) {
      doc.sendCreatingDraft('/whole-invoice', 'POST', { reasonIds }, `الفاتورة رقم ${invoiceId}`);
    }
  };

  /** A grid row into the entry row, to change it; OK then replaces the line (its discount stays unless typed). */
  const editLine = (line) => entryRow.fill({
    ...EMPTY_ENTRY,
    productId: line.productId,
    batch: againstInvoice ? { batchNumber: line.batchNumber, expiryDate: line.expiryDate } : null,
    batchNumber: line.batchNumber,
    expiryDate: formatExpiry(line.expiryDate),
    quantity: line.quantity,
    costDiscountPercent: line.costDiscountPercent ?? '',
    reasonIds: reasonIdsOf(line),
  }, quantityRef);

  const chooseBatch = (batch) => {
    setEntry((previous) => ({ ...previous, batch }));
    if (batch) {
      quantityRef.current?.focus();
      quantityRef.current?.select();
    }
  };

  // --- the document ---

  const newReturn = () => {
    doc.openNew();
    entryRow.clear();
  };

  const deleteThisDraft = async () => {
    if (await doc.deleteDraft(`حذف مسودة مرتجع المبيعات رقم ${salesReturn.id}؟`)) {
      newReturn();
    }
  };

  /** Posts once the user confirms bringing back products partly with serials, when there are some. */
  const postReturn = async () => {
    if (!await confirmPartlySerialized(confirm, serialRows, 'ترحيل المرتجع؟', products.options)) {
      return;
    }
    await doc.sendToDraft('/post', 'POST');
    if (againstInvoice) {
      await reloadBatches();
    }
  };

  const columnDefs = gridColumns({
    againstInvoice, isPosted, onDelete: (line) => doc.sendToDraft(`/lines/${line.id}`, 'DELETE'),
  });
  const fieldRefs = againstInvoice
    ? [productRef, batchRef, quantityRef, reasonsRef, okRef]
    : [productRef, batchRef, expiryRef, quantityRef, discountRef, costDiscountRef, reasonsRef, okRef];

  /** A scan's product, and a pack's lot and expiry, into the entry row: to enter its line. */
  const scannedIntoEntryRow = (productId, pack) => {
    // Against an invoice the batch is picked from the invoice's: the pack's, which the line's OK checks it sold
    const batch = againstInvoice && pack?.batchNumber && pack?.expiryDate
      ? { batchNumber: pack.batchNumber, expiryDate: pack.expiryDate }
      : null;
    entryRow.fill({
      ...EMPTY_ENTRY, productId, batch, batchNumber: pack?.batchNumber ?? '',
      expiryDate: formatExpiry(pack?.expiryDate),
    }, batch ? quantityRef : batchRef);
    return null;
  };

  return <DocumentWindow>
    <HeaderRow wrap>
      <DocumentTitle title={salesReturn ? `مرتجع مبيعات رقم ${salesReturn.id}` : 'مرتجع مبيعات جديد'}
        status={documentStatus(salesReturn, { newLabel: 'جديد', postedLabel: 'مُرحَّل' })} />
      <HeaderCombobox id={`${formId}-customer`} label="العميل" basis={220} options={customers.options}
        value={header.customerId} disabled={!editable || againstInvoice || hasLines} placeholder="اختر العميل…"
        onChange={(customerId) => doc.changeHeader({ customerId })} />
      <HeaderCombobox id={`${formId}-warehouse`} label="المخزن" basis={170} options={warehouses.options}
        value={header.warehouseId} disabled={!editable || againstInvoice || hasLines}
        onChange={(warehouseId) => doc.changeHeader({ warehouseId })} />
      <TextField size="small" label="فاتورة المبيعات" placeholder="بدون" value={invoiceText}
        disabled={!editable || hasLines} sx={{ flex: '0 1 140px' }}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'numeric', dir: 'ltr' } }}
        onChange={(event) => setTypedInvoice(event.target.value)} onBlur={enterInvoice} />
      <DescriptionField value={header.description} disabled={!editable}
        onChange={(description) => doc.editHeader({ description })} onBlur={() => doc.saveHeader()} />
    </HeaderRow>

    <DocumentAlerts loadError={doc.loadError} optionsError={customers.error ?? warehouses.error ?? products.error ?? reasons.error}
      headerWarning={entryRow.errors.header} />

    {editable && <ScanBox products={productOptions} rows={salesReturn ? serialRows : null}
      onScanPiece={(productId, piece) => doc.sendToDraft('/scanned-pieces', 'POST', { productId, ...piece })}
      onProduct={scannedIntoEntryRow} />}

    {editable && <EntryRow fieldRefs={fieldRefs}>
      <ProductField productRef={productRef} options={productOptions} value={entry.productId}
        onChange={(productId) => setEntry((previous) => ({ ...previous, productId, batch: null }))}
        placeholder={againstInvoice ? 'صنف من الفاتورة…' : undefined}
        error={entryRow.errors.productId ?? pricingError?.message} />
      {againstInvoice
        ? <BatchPicker options={batchOptions} value={entry.batch} inputRef={batchRef} error={entryRow.errors.batch}
          loading={batchesLoading} loadError={batchOptionsError} availableLabel="متاح للإرجاع" onChange={chooseBatch}
          noOptionsText={entry.productId == null ? 'اختر الصنف أولاً' : 'لا يوجد ما يُرجع من هذا الصنف في الفاتورة'} />
        : <>
          <EntryField label="التشغيلة" kind="batch" value={entry.batchNumber} onChange={setField('batchNumber')}
            inputRef={batchRef} error={entryRow.errors.batchNumber} minWidth={100} />
          <ExpiryField value={entry.expiryDate} onChange={setField('expiryDate')} inputRef={expiryRef}
            error={entryRow.errors.expiryDate} />
        </>}
      <EntryField label="الكمية" kind="numeric" value={entry.quantity} onChange={setField('quantity')}
        inputRef={quantityRef} error={entryRow.errors.quantity} />
      {!againstInvoice && <>
        <EntryField label={discountFieldLabel(chosenProduct, SALES_DISCOUNT_LABEL)} kind="decimal"
          value={entry.discountPercent}
          onChange={setField('discountPercent')} minWidth={170}
          inputRef={discountRef} disabled={!mayChangeDiscounts} error={entryRow.errors.discountPercent}
          placeholder={discountItGets == null ? undefined : formatAmount(discountItGets)} />
        <EntryField label={discountFieldLabel(chosenProduct, 'خصم التكلفة شامل الضريبة %', 'خصم التكلفة %')}
          kind="decimal" value={entry.costDiscountPercent}
          onChange={setField('costDiscountPercent')} inputRef={costDiscountRef}
          error={entryRow.errors.costDiscountPercent} minWidth={230}
          helperText={pricing ? (pricing.unitCost == null ? 'لا رصيد'
            : `المتوسط شامل الضريبة ${formatAmount(pricing.averageDiscountPercent ?? '0')}%`) : undefined} />
      </>}
      <ReasonsPicker options={reasons.options} value={entry.reasonIds} onChange={setField('reasonIds')}
        inputRef={reasonsRef} error={entryRow.errors.reasonIds} />
      <OkButton okRef={okRef} onClick={saveEntry} updating={existingLine != null} />
      {againstInvoice && <WholeInvoiceButton api={doc.api} isNew={doc.isNew} options={reasons.options}
        disabled={doc.headerUnsaved} onFill={fillWholeInvoice} />}
    </EntryRow>}

    <LinesGrid rows={lines} columnDefs={columnDefs} readOnly={isPosted} onEdit={editLine}
      emptyText={doc.isNew ? NEW_DOCUMENT_HINT : 'أدخل الأصناف المرتجعة: الصنف والتشغيلة والكمية ثم OK'} />

    <SerialsSection rows={serialRows} editable={editable}
      onAdd={(lineId, serialNumber) => doc.sendToDraft(`/lines/${lineId}/serials`, 'POST', { serialNumber })}
      onDelete={deleteSerial} />

    <DocumentActions api={doc.api} isNew={doc.isNew} isDraft={isDraft} pending={doc.pending} headerUnsaved={doc.headerUnsaved}
      nextStep={{ onClick: postReturn, disabled: !hasLines || salesReturn?.stockValue == null }}
      onDeleteDraft={deleteThisDraft} onNew={newReturn}
      onPrint={salesReturn ? () => openPrintout('sales-return', salesReturn.id) : undefined}>
      <Total label="التكلفة بدون ضريبة" value={salesReturn ? salesReturn.stockValue : '0'} />
      <Total label="الصافي بدون ضريبة" value={salesReturn?.netTotal ?? '0'} />
      <Total label="الضريبة" value={salesReturn?.vatTotal ?? '0'} />
      {salesReturn && isNonZero(salesReturn.roundingDifference) &&
        <Total label="فرق التقريب" value={salesReturn.roundingDifference} />}
      <Total label="الإجمالي" value={salesReturn?.total ?? '0'} strong />
    </DocumentActions>
  </DocumentWindow>;
}
