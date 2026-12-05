'use client';

import { Box, Stack, TextField, Typography } from '@mui/material';
import VirtualAutocomplete from '@/components/ui/VirtualAutocomplete';
import { useMemo, useRef, useState } from 'react';
import { formatExpiry } from '@/utils/expiryDates';
import { isFull, limitOf, partlySerialized } from '@/utils/serialScans';
import { formatAmount } from './amounts';
import { EntryRow, OkButton } from './EntryFields';
import { checkSerialNumber, hasErrors } from './entryChecks';
import { deleteColumn, expiryColumn, LinesGrid, textColumn } from './LinesGrid';

/*
 * The serial numbers of a document's pieces: a piece may carry one. Beside or under a document's rows: batch rows where
 * stock comes in or a line is one batch (a purchase invoice's batches, an opening balance's, a sales return's or a
 * purchase return's lines), or product lines where stock goes out of any batch (a sales invoice's, a stock
 * transfer's), each serial then being of the batch the piece is in. A row takes at most its limit of them; its other
 * units are pieces without a serial.
 *
 * Typed in here: the row, then the serial. Enter in the serial sends it at once, and the row stays chosen with the
 * serial emptied, so the next piece's follows. A pack's DataMatrix is scanned in the document's scan box (ScanBox),
 * which puts its serial on its row. The backend checks what can't be seen here: a serial already in stock or not in
 * the warehouse, another batch's...
 */

const rowLabel = (row) => (row.batchNumber
  ? `${row.productName} · ${row.batchNumber} · ${formatExpiry(row.expiryDate)}`
  : row.productName);

const serialColumns = ({ readOnly, onDelete }) => [
  textColumn('productName', 'الصنف', { flex: 2, minWidth: 140 }),
  textColumn('batchNumber', 'التشغيلة'),
  expiryColumn(),
  textColumn('serialNumber', 'السيريال', { flex: 2, minWidth: 140 }),
  ...deleteColumn(readOnly, onDelete, (row) => `${row.productName} ${row.serialNumber}`),
];

/**
 * Before posting a document that brings stock in: true once the user confirms bringing in the products whose units are
 * partly with serials and partly without, or straight away when there are none. A product whose packs carry a
 * DataMatrix isn't asked about: posting refuses it until all its units have their serials.
 *
 * @param confirm  useConfirm()'s
 * @param rows     the serials section's rows
 * @param title    the dialog's title, e.g. "ترحيل الفاتورة؟"
 * @param products useOptions('products')'s options, which say which products have a DataMatrix
 */
export async function confirmPartlySerialized(confirm, rows, title, products) {
  const withDatamatrix = new Set(products.filter((product) => product.hasDatamatrix).map((product) => product.value));
  const partly = partlySerialized(rows.filter((row) => !withDatamatrix.has(row.productId)));
  if (partly.length === 0) {
    return true;
  }
  const listed = partly.map((product) => `- ${product.productName}: ${formatAmount(String(product.serials))} من `
    + `${formatAmount(String(product.quantity))} وحدة بسيريال`).join('\n');
  return confirm({
    title,
    message: `أصناف بعض وحداتها بسيريال وبعضها بدون:\n${listed}\nالوحدات الباقية تُسجَّل بدون سيريال.`,
    confirmLabel: 'ترحيل', color: 'warning',
  });
}

/**
 * @param rows     the rows: { rowId, productId, productName, batchNumber and expiryDate (none for a product line),
 *                 quantity, limit (optional: fewer serials than its quantity), serials: [{ id, serialNumber,
 *                 batchNumber, expiryDate }] }
 * @param editable whether serials may be added and deleted (a draft's, at the step it takes them)
 * @param onAdd    (rowId, serialNumber): sends a serial for the row
 * @param onDelete (serial id, its row): deletes one
 * @param actions  the document's own buttons, beside the section's title (e.g. the transfer's automatic serials)
 */
export function SerialsSection({ rows, editable, onAdd, onDelete, actions }) {
  const [rowId, setRowId] = useState(null);
  const [serialNumber, setSerialNumber] = useState('');
  const [errors, setErrors] = useState({});
  const rowRef = useRef(null);
  const serialRef = useRef(null);
  const okRef = useRef(null);

  const serialRows = useMemo(() => rows.flatMap((row) => row.serials.map((serial) => ({
    ...serial, rowId: row.rowId, productId: row.productId, productName: row.productName,
  }))), [rows]);
  // A row deleted meanwhile (with its serials) is no longer chosen
  const chosen = rows.find((row) => row.rowId === rowId) ?? null;

  const choose = (row) => {
    setRowId(row?.rowId ?? null);
    setErrors((previous) => ({ ...previous, rowId: null }));
    if (row) {
      serialRef.current?.focus();
    }
  };

  /** Whether the product's serial is on the document already, on any of its rows. */
  const isOnDocument = (row, serial) => serial != null && row != null && serialRows.some(
    (candidate) => candidate.productId === row.productId && candidate.serialNumber === serial);

  /** Sends the serial; the batch row stays chosen and the serial is emptied for the next piece. */
  const save = () => {
    const serial = checkSerialNumber(serialNumber);
    const nextErrors = {
      rowId: chosen == null ? 'اختر البند' : (isFull(chosen) ? 'سيريالات البند مكتملة' : null),
      serialNumber: serial.error ?? (isOnDocument(chosen, serial.serialNumber) ? 'مُدخل بالفعل' : null),
    };
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      return;
    }
    onAdd(chosen.rowId, serial.serialNumber);
    setSerialNumber('');
    serialRef.current?.focus();
  };

  /** Enter sends the serial at once, rather than moving on to OK. */
  const handleSerialKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      save();
    }
  };

  const renderOption = ({ key, ...props }, row) => <li key={key} {...props}>
    <Stack direction="row" spacing={1} sx={{ width: '100%', alignItems: 'baseline' }}>
      <span>{row.productName}</span>
      {row.batchNumber && <bdi style={{ direction: 'ltr', color: '#5b6876' }}>
        {row.batchNumber} · {formatExpiry(row.expiryDate)}
      </bdi>}
      <Box sx={{ flex: 1 }} />
      <Typography variant="caption" color={isFull(row) ? 'success.main' : 'text.secondary'}>
        {formatAmount(String(row.serials.length))} / {formatAmount(limitOf(row))}
      </Typography>
    </Stack>
  </li>;

  if (!editable && serialRows.length === 0) {
    return null;
  }
  return <>
    <Stack direction="row" spacing={2} sx={{ flexShrink: 0, alignItems: 'center' }}>
      <Typography variant="subtitle2">السيريالات</Typography>
      {editable && actions}
    </Stack>
    {editable && <EntryRow fieldRefs={[rowRef, serialRef, okRef]}>
      <VirtualAutocomplete size="small" sx={{ flex: 3, minWidth: 200 }} options={rows} value={chosen}
        onChange={(event, row) => choose(row)} getOptionLabel={rowLabel}
        isOptionEqualToValue={(option, value) => option.rowId === value.rowId} renderOption={renderOption}
        autoHighlight openOnFocus noOptionsText="لا توجد بنود في المستند"
        renderInput={(params) => <TextField {...params} label="البند" placeholder="صنف أو تشغيلة…"
          inputRef={rowRef} error={!!errors.rowId} helperText={errors.rowId ?? (chosen
            ? `${formatAmount(String(chosen.serials.length))} من ${formatAmount(limitOf(chosen))} بسيريال`
            : undefined)} />} />
      <TextField size="small" label="السيريال" value={serialNumber} sx={{ flex: 2, minWidth: 140 }}
        inputRef={serialRef} error={!!errors.serialNumber} helperText={errors.serialNumber}
        onChange={(event) => {
          setSerialNumber(event.target.value);
          setErrors((previous) => ({ ...previous, serialNumber: null }));
        }}
        onKeyDown={handleSerialKeyDown} slotProps={{ htmlInput: { dir: 'ltr' } }} />
      <OkButton okRef={okRef} onClick={save} updating={false} />
    </EntryRow>}
    <LinesGrid rows={serialRows} columnDefs={serialColumns({ readOnly: !editable, onDelete: (row) => onDelete(row.id, row) })}
      readOnly={!editable} onEdit={(row) => choose(rows.find((candidate) => candidate.rowId === row.rowId))}
      minHeight={100}
      emptyText={rows.length === 0 ? 'السيريالات تُدخل لبنود المستند: أدخل البنود أولاً، أو امسح كود DataMatrix'
        : 'امسح كود DataMatrix لكل عبوة، أو اختر البند ثم اكتب السيريال؛ Enter يحفظ'} />
  </>;
}
