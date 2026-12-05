'use client';

import { Alert, Stack, TextField } from '@mui/material';
import VirtualAutocomplete from '@/components/ui/VirtualAutocomplete';
import { useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { formatExpiry } from '@/utils/expiryDates';
import { fetchJson } from '@/utils/fetchJson';
import {
  GROUP_SEPARATOR, gtinOf, isPlainBarcode, isSeparatorKey, parseDataMatrix, scannedCharacter, scannerCharacter,
} from '@/utils/gs1';
import { isFull, productsOfBarcode, rowForScan, scannedProduct } from '@/utils/serialScans';
import { EntryRow, OkButton } from './EntryFields';
import { checkExpiry, checkSerialNumber, hasErrors } from './entryChecks';

/*
 * A document's scan box, above its grids: one field for whatever a scanner reads off a pack, its plain barcode or its
 * GS1 DataMatrix (utils/gs1).
 *
 * - A plain barcode picks its product into the document's entry row (onProduct), as scanning it into the product field
 *   would. A product whose packs carry a DataMatrix asks for the DataMatrix instead: its units move by serial.
 * - A DataMatrix shows the pack's GTIN, lot, expiry and serial, and finds its product by GTIN. Where the document takes
 *   serials now (rows given), the serial goes on: on the row of the pack's product (and lot and expiry month, for batch
 *   rows: utils/serialScans) with the lot and expiry, for the backend to check against the piece's batch (onAdd); or a
 *   document that puts packs on their lot's row itself takes it whole (onScanPiece). Elsewhere (its products step, a
 *   document not saved yet), or when the document has no row for it, the pack's product, lot and expiry go into the
 *   entry row (onProduct). What doesn't go on stops with its reason, its fields kept for correcting and OK; several
 *   rows that match are offered to choose from.
 *
 * Keys are typed by their physical key, so a scanner's code stays Latin in an Arabic layout, and the settings'
 * separator key (e.g. F8) types GS; written straight into the field, as a scanner types faster than the page redraws.
 * A scanner's keys typed with the cursor elsewhere (in the entry row, after a product went into it) are told by their
 * speed and go into the scan field, what the first of them typed where the cursor was taken back. With several dashboard
 * windows open, into the scan box of the window in front only.
 */

const EMPTY_PACK = { gtin: '', batchNumber: '', expiry: '', serialNumber: '' };

// A scanner types its code key after key a few milliseconds apart, a person much slower (a held key repeats about
// every 33 ms, but says so): this many keys this close are a scanner's
const SCANNER_KEYS = 4;
const SCANNER_GAP_MS = 35;
const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock'];

/** A text field's value, to put back what a scanner's first keys typed into it; null for another element. */
const valueOf = (element) => (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
  ? element.value
  : null);

/**
 * Whether a scanner's keys typed outside the scan field are its own: on a form's own page, yes; among dashboard windows,
 * if it is the window in front's (or, when none is, the keys are typed in its window).
 */
function takesScans(field, target) {
  const ownWindow = field.closest('[data-dashboard-window]');
  if (!ownWindow) {
    return true;
  }
  const front = document.querySelector('[data-dashboard-window][data-front="true"]');
  return front ? front === ownWindow : ownWindow.contains(target);
}

/** Puts a text field's value back, as its own setter would, for React to see the change. */
function putBack(element, value) {
  if (value === null || element.value === value) {
    return;
  }
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

const rowLabel = (row) => (row.batchNumber
  ? `${row.productName} · ${row.batchNumber} · ${formatExpiry(row.expiryDate)}`
  : row.productName);

/**
 * @param products    useOptions('products')'s options: their barcodes (code), GTINs and hasDatamatrix
 * @param rows        the serials section's rows, where the document takes serials now; null where it doesn't
 * @param onAdd       (rowId, serialNumber, { batchNumber, expiryDate }): sends a scanned piece's serial for its row
 * @param onScanPiece (productId, { batchNumber, expiryDate, serialNumber }): a document that puts a pack on its lot's
 *                    row itself (made or raised as needed); none where rows only take serials
 * @param onProduct   (productId, { batchNumber, expiryDate } or null for a plain barcode): puts the product (and the
 *                    pack's lot and expiry, where the entry row has them) into the entry row; returns why it can't
 *                    (shown), or nothing
 */
export function ScanBox({ products, rows, onAdd, onScanPiece, onProduct }) {
  const [pack, setPack] = useState(EMPTY_PACK);
  // The rows a pack matched when several did, to choose from
  const [choices, setChoices] = useState(null);
  // The products a plain barcode names when several share it (the same pack at two prices), to choose from
  const [productChoices, setProductChoices] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [message, setMessage] = useState(null);
  const [errors, setErrors] = useState({});
  const scanRef = useRef(null);
  const rowRef = useRef(null);
  const gtinRef = useRef(null);
  const batchRef = useRef(null);
  const expiryRef = useRef(null);
  const serialRef = useRef(null);
  const okRef = useRef(null);

  const { data: scanner } = useSWR('/api/settings/scanner', fetchJson);
  const separator = scanner?.groupSeparator ?? null;
  const separatorKey = isSeparatorKey(separator) ? separator : null;

  // Several rows matched the pack: the cursor into البند, its list open, once it's shown (it isn't until there are
  // rows to choose from)
  useEffect(() => {
    if (choices) {
      rowRef.current?.focus();
    }
  }, [choices]);

  // A scanner's keys typed outside the scan field: into it once they're told from a person's
  useEffect(() => {
    // The keys typed so far close together: their characters, the last one's time, and the fields they typed into
    // with what each held before
    let burst = null;
    const handleKeyDown = (event) => {
      if (MODIFIER_KEYS.includes(event.key)) {
        // A scanner presses Shift for a capital letter
        return;
      }
      const field = scanRef.current;
      const character = scannerCharacter(event, separatorKey);
      if (!field || event.target === field || character === null || event.repeat || event.isComposing
        || event.target.closest?.('[role="dialog"]') || !takesScans(field, event.target)) {
        burst = null;
        return;
      }
      if (!burst || event.timeStamp - burst.last > SCANNER_GAP_MS) {
        burst = { characters: [], last: 0, fields: new Map() };
      }
      burst.characters.push(character);
      burst.last = event.timeStamp;
      if (!burst.fields.has(event.target)) {
        burst.fields.set(event.target, valueOf(event.target));
      }
      if (burst.characters.length < SCANNER_KEYS) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      burst.fields.forEach((value, element) => putBack(element, value));
      field.focus();
      field.value = burst.characters.join('');
      burst = null;
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [separatorKey]);

  /** Whether the product's serial is on the document already, on any of its rows. */
  const isOnDocument = (productId, serialNumber) => (rows ?? []).some((row) => row.productId === productId
    && row.serials.some((serial) => serial.serialNumber === serialNumber));

  /** A pack went on: the box ready for the next code. */
  const done = () => {
    setChoices(null);
    setChosen(null);
    scanRef.current?.focus();
  };

  /** A product into the entry row, which takes the cursor (its next field is typed in next); or why it can't. */
  const intoEntryRow = (productId, scanned) => {
    setChoices(null);
    setChosen(null);
    setProductChoices(null);
    setMessage(onProduct(productId, scanned) ?? null);
  };

  /** A plain barcode: its product into the entry row, unless it has a DataMatrix to scan instead. */
  const readBarcode = (code) => {
    setPack(EMPTY_PACK);
    setProductChoices(null);
    const named = productsOfBarcode(products, code);
    const withDatamatrix = named.find((product) => product.hasDatamatrix);
    if (named.length === 0) {
      setMessage(`لا يوجد صنف بالباركود ${code}`);
    } else if (withDatamatrix) {
      setMessage(`الصنف "${withDatamatrix.label}" يحمل DataMatrix: امسح كود DataMatrix على العبوة بدلاً من الباركود`);
    } else if (named.length > 1) {
      setProductChoices(named);
      setMessage(`أكثر من صنف بالباركود ${code}: اختر الصنف`);
    } else {
      intoEntryRow(named[0].value, null);
    }
  };

  /**
   * A pack (scanned, or its fields corrected and OK pressed): its serial for its row (the one chosen of the rows it
   * matched, else the one it matches), or the pack whole, or its product into the entry row.
   */
  const sendPack = ({ gtin, batchNumber, expiryDate, serialNumber: typed }, chosenRow) => {
    const serial = checkSerialNumber(typed ?? '');
    const gtin14 = gtinOf(gtin);
    const productIds = products.filter((product) => product.gtin === gtin14).map((product) => product.value);
    const nextErrors = {
      gtin: gtin14 == null ? 'GTIN غير صحيح' : (productIds.length === 0 ? 'لا يوجد صنف بهذا الـ GTIN' : null),
      serialNumber: rows ? (serial.error ?? null) : null,
    };
    setErrors(nextErrors);
    setMessage(null);
    if (hasErrors(nextErrors)) {
      return;
    }
    // Lots are kept upper case, as the backend keeps them, so a lot typed in matches its row
    const scanned = { batchNumber: batchNumber ? batchNumber.trim().toUpperCase() : null, expiryDate: expiryDate || null };
    const toEntryRow = () => {
      const product = scannedProduct(rows ?? [], productIds);
      if (product.error) {
        setMessage(product.error);
        return;
      }
      intoEntryRow(product.productId, scanned);
      // The entry row takes no serial: the pack is scanned again once its line is saved, and its serials can be named
      if (serial.serialNumber) {
        setMessage((previous) => previous ?? `أُدخل الصنف في سطر الإدخال، ولم يُسجَّل السيريال ${serial.serialNumber}: `
          + 'احفظ السطر ثم امسح العبوة مرة أخرى حين يظهر قسم السيريالات');
      }
    };
    if (!rows) {
      toEntryRow();
      return;
    }
    if (onScanPiece && !chosenRow) {
      const product = scannedProduct(rows, productIds);
      if (product.error) {
        setMessage(product.error);
      } else if (!scanned.batchNumber || !scanned.expiryDate) {
        setMessage('العبوة لا تحمل تشغيلتها (10) وصلاحيتها (17): أدخلهما ثم OK');
      } else if (isOnDocument(product.productId, serial.serialNumber)) {
        setErrors({ serialNumber: 'مُدخل بالفعل' });
      } else {
        onScanPiece(product.productId, { ...scanned, serialNumber: serial.serialNumber });
        done();
      }
      return;
    }
    const match = chosenRow ? { row: chosenRow } : rowForScan(rows, productIds, scanned, isFull);
    if (match.missing) {
      // Not on the document: into the entry row, to be added as a line
      toEntryRow();
      return;
    }
    if (match.error) {
      setMessage(match.error);
      return;
    }
    if (match.rows) {
      setChoices(match.rows);
      setChosen(null);
      setMessage('أكثر من بند يطابق العبوة: اختر البند ثم OK');
      return;
    }
    if (isOnDocument(match.row.productId, serial.serialNumber)) {
      setErrors({ serialNumber: 'مُدخل بالفعل' });
      return;
    }
    onAdd(match.row.rowId, serial.serialNumber, scanned);
    done();
  };

  /**
   * What the scanner read: a plain barcode, or a DataMatrix, its fields shown. The field is emptied for the next code
   * either way; one that can't be read is quoted in the message, its separators shown as ␝ (for checking the scanner's
   * setting).
   */
  const readScan = () => {
    const scanned = scanRef.current?.value ?? '';
    scanRef.current.value = '';
    setErrors({});
    if (scanned.trim() === '') {
      return;
    }
    if (isPlainBarcode(scanned)) {
      readBarcode(scanned.trim());
      return;
    }
    const parsed = parseDataMatrix(scanned, separatorKey ? null : separator);
    setChoices(null);
    if (parsed.error) {
      setMessage(`${parsed.error} — الكود: ${scanned.replaceAll(GROUP_SEPARATOR, '␝')}`);
      return;
    }
    setPack({
      gtin: parsed.gtin ?? '', batchNumber: parsed.batchNumber ?? '', expiry: formatExpiry(parsed.expiryDate),
      serialNumber: parsed.serialNumber ?? '',
    });
    sendPack(parsed, null);
  };

  /** OK: the fields as they are now, corrected or typed, for the row chosen or the one they match. */
  const sendFields = () => {
    const expiry = pack.expiry.trim() === '' ? { date: null } : checkExpiry(pack.expiry);
    if (expiry.error) {
      setErrors({ expiry: expiry.error });
      return;
    }
    sendPack({
      gtin: pack.gtin, batchNumber: pack.batchNumber.trim(), expiryDate: expiry.date,
      serialNumber: pack.serialNumber,
    }, choices && chosen && choices.includes(chosen) ? chosen : null);
  };

  const handleScanKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      readScan();
      return;
    }
    const character = scannedCharacter(event, separatorKey);
    if (character !== null) {
      event.preventDefault();
      const input = event.target;
      input.setRangeText(character, input.selectionStart, input.selectionEnd, 'end');
    }
  };

  const packField = (name, label, ref, sx) => <TextField size="small" label={label} value={pack[name]} sx={sx}
    inputRef={ref} error={!!errors[name]} helperText={errors[name]}
    onChange={(event) => {
      setPack((previous) => ({ ...previous, [name]: event.target.value }));
      setErrors((previous) => ({ ...previous, [name]: null }));
    }}
    onKeyDown={name === 'serialNumber' ? (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        sendFields();
      }
    } : undefined}
    slotProps={{ htmlInput: { dir: 'ltr', ...(name === 'batchNumber' && { maxLength: 50 }) } }} />;

  return <Stack spacing={1} sx={{ flexShrink: 0 }}>
    <TextField size="small" label="امسح باركود الصنف أو كود DataMatrix" autoFocus inputRef={scanRef}
      onKeyDown={handleScanKeyDown}
      helperText={separator ? `فاصل المجموعات في الماسح: ${separator}` : 'الماسح يكتب فاصل المجموعات بنفسه'}
      // Its text is written straight into it, which the label wouldn't notice: always above
      slotProps={{ inputLabel: { shrink: true }, htmlInput: { dir: 'ltr', autoComplete: 'off' } }} />
    {(pack.gtin || pack.serialNumber || choices) && <EntryRow
      fieldRefs={[...(choices ? [rowRef] : []), gtinRef, batchRef, expiryRef, serialRef, okRef]}>
      {choices && <VirtualAutocomplete size="small" sx={{ flex: 3, minWidth: 260 }} options={choices} value={chosen}
        onChange={(event, row) => setChosen(row)} getOptionLabel={rowLabel}
        isOptionEqualToValue={(option, value) => option.rowId === value.rowId} autoHighlight openOnFocus
        renderInput={(params) => <TextField {...params} label="البند" inputRef={rowRef} />} />}
      {packField('gtin', 'GTIN', gtinRef, { flex: 2, minWidth: 150 })}
      {packField('batchNumber', 'التشغيلة', batchRef, { flex: 1, minWidth: 100 })}
      {packField('expiry', 'الصلاحية', expiryRef, { width: 120 })}
      {packField('serialNumber', 'السيريال', serialRef, { flex: 2, minWidth: 160 })}
      <OkButton okRef={okRef} onClick={sendFields} updating={false} />
    </EntryRow>}
    {productChoices && <VirtualAutocomplete size="small" sx={{ maxWidth: 520 }} options={productChoices} value={null}
      onChange={(event, product) => product && intoEntryRow(product.value, null)}
      getOptionLabel={(product) => (product.detail ? `${product.label} · ${product.detail}` : product.label)}
      isOptionEqualToValue={(option, value) => option.value === value.value} autoHighlight openOnFocus
      renderInput={(params) => <TextField {...params} label="الصنف" autoFocus />} />}
    {message && <Alert severity="warning" sx={{ py: 0 }} onClose={() => setMessage(null)}>{message}</Alert>}
  </Stack>;
}
