'use client';

import {
  Alert, Box, Button, FormLabel, Stack, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import useSWR, { useSWRConfig } from 'swr';
import { useContext, useRef, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Combobox } from '@/components/ui/ComboBox2';
import { errorMessageFromBody } from '@/utils/errorMessages';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { sendOrShowError } from '@/utils/sendOrShowError';
import { usePermissions } from '@/utils/usePermissions';
import { useUpdateOpenForms } from '@/utils/useUpdateSearchParams';
import { COMBOBOX_PROPS, useOptions } from './document/comboboxOptions';
import { DocumentWindow } from './document/DocumentLayout';
import { amountColumn, LinesGrid, textColumn } from './document/LinesGrid';
import { LOSS_COLOR, NUMBER_CELL } from './document/amounts';

const API = '/api/faxes';
const PAGE = '/dashboard/fax';
// The backend's FaxService.MAX_FILE_BYTES
const MAX_FILE_MEGABYTES = 5;
// A line whose price differs from ours, and the one being matched
const PRICE_DIFFERS_ROW = { backgroundColor: '#fff4e5' };
const SELECTED_ROW = { backgroundColor: '#e3f2fd' };
// An ignored code's: a product we don't carry
const IGNORED_COLOR = '#757575';

/** Which of the fax's lines the grid shows. */
const FILTERS = [
  { value: 'all', label: 'الكل', keeps: () => true },
  { value: 'unmatched', label: 'غير مربوطة', keeps: (line) => line.productId == null && !line.ignored },
  { value: 'ignored', label: 'مستبعدة', keeps: (line) => line.ignored },
  { value: 'priceDiffers', label: 'سعر الجمهور مختلف', keeps: (line) => line.priceDiffers },
];

const COLUMNS = [
  { ...textColumn('sheetRow', 'الصف', { flex: 0, minWidth: 70 }), width: 70, cellStyle: NUMBER_CELL },
  textColumn('code', 'كود المورد', { minWidth: 100 }),
  textColumn('name', 'اسم الصنف عند المورد', { flex: 2, minWidth: 160 }),
  amountColumn('publicPrice', 'سعر الجمهور عند المورد'),
  amountColumn('discountPercent', 'الخصم %', 80),
  { ...textColumn('productId', 'كود الصنف عندنا', { minWidth: 90 }), cellStyle: NUMBER_CELL },
  {
    ...textColumn('productName', 'الصنف عندنا', { flex: 2, minWidth: 160 }),
    valueFormatter: ({ value, data }) => value ?? (data.ignored ? 'مستبعد (لا نتعامل فيه)' : 'غير مربوط'),
    // Both ways: the grid keeps a style a cell had until it's given another
    cellStyle: ({ value, data }) => {
      if (value != null) {
        return { color: 'inherit' };
      }
      return { color: data.ignored ? IGNORED_COLOR : LOSS_COLOR };
    },
  },
  amountColumn('productPublicPrice', 'سعر الجمهور عندنا'),
];

/** A date-time as the backend sends it ("2026-11-22T08:30:00.123"), to the minute. */
const shownDateTime = (value) => (value ? value.replace('T', ' ').slice(0, 16) : '');

/**
 * A supplier's fax (فاكس, /api/faxes): importing one from its Excel file, and its page. Each line is a product as the
 * supplier wrote it, and our product its code is; a code not matched yet is matched here, by clicking its line, or
 * left for later (ربط أكواد الموردين lists them all, with suggestions). Matching a code matches it on every fax; an
 * ignored one (a product we don't carry) shows as such, and matching it here brings it back.
 *
 * @param {string} [props.faxId] the fax to show, from the URL; none to import one
 */
export default function FaxForm({ formId, formTitle, faxId }) {
  const updateOpenFormUrl = useUpdateOpenForms(formId);
  // What the import just done answered besides the fax: the codes the file had twice, shown on the fax's page
  const [lastImport, setLastImport] = useState(null);
  const openFax = (id) => {
    const idPart = id == null ? '' : `&faxId=${encodeURIComponent(id)}`;
    updateOpenFormUrl(`${PAGE}?formTitle=${encodeURIComponent(formTitle)}${idPart}`);
  };

  const repeatedCodes = lastImport?.faxId === Number(faxId) ? lastImport.repeatedCodes : [];
  return faxId
    ? <FaxPage key={faxId} faxId={faxId} repeatedCodes={repeatedCodes} onNewFax={() => openFax(null)} />
    : <FaxImport onImported={(imported) => {
      setLastImport({ faxId: imported.fax.id, repeatedCodes: imported.repeatedCodes });
      openFax(imported.fax.id);
    }} />;
}

/** Sends a request and answers with its JSON body; null (the error shown) when it's refused or fails. */
async function sendForJson(csrfFetch, url, options, setErrorMessage) {
  const response = await sendOrShowError(() => csrfFetch(url, options), setErrorMessage);
  if (!response) {
    return null;
  }
  if (!response.ok) {
    setErrorMessage(await readErrorMessage(response));
    return null;
  }
  return response.status === 204 ? {} : response.json();
}

/** Choosing the supplier and the Excel file, and importing it; onImported gets what the backend answered. */
function FaxImport({ onImported }) {
  const { csrfFetch } = useContext(AuthContext);
  const { mutate } = useSWRConfig();
  const suppliers = useOptions('suppliers');
  const [supplierId, setSupplierId] = useState(null);
  const [file, setFile] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileInput = useRef(null);

  const importFile = async () => {
    setErrorMessage(null);
    if (file.size > MAX_FILE_MEGABYTES * 1024 * 1024) {
      // Checked here too: a much larger file may be cut off on its way to the backend, before it could say why
      setErrorMessage(errorMessageFromBody({
        errorCode: 'FAX_FILE_TOO_LARGE', errorParams: { maxMegabytes: MAX_FILE_MEGABYTES },
      }));
      return;
    }
    setImporting(true);
    try {
      const imported = await sendForJson(csrfFetch,
        `${API}?supplierId=${supplierId}&fileName=${encodeURIComponent(file.name)}`,
        { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file },
        setErrorMessage);
      if (imported) {
        await mutate(`${API}/${imported.fax.id}`, imported.fax, { revalidate: false });
        onImported(imported);
      }
    } finally {
      setImporting(false);
    }
  };

  return <Box sx={{ height: '100%', overflow: 'auto', p: 2, boxSizing: 'border-box' }}>
    <Stack spacing={2} sx={{ maxWidth: 560 }}>
      <Typography variant="h6">استيراد فاكس</Typography>
      <Alert severity="info">
        اختر المورد وملف الفاكس (Excel). يُقرأ من كل صف: كود الصنف عند المورد، واسمه، والخصم، وسعر الجمهور، من الأعمدة
        المحددة للمورد في ادخال الموردين. الافتراضي: الكود في العمود <bdi>A</bdi>، والاسم في <bdi>B</bdi>، والخصم في{' '}
        <bdi>C</bdi>، والسعر في <bdi>D</bdi>، والبيانات من الصف 2.
      </Alert>
      {suppliers.error && <Alert severity="error">{suppliers.error.message}</Alert>}
      {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}
      <Box>
        <FormLabel id="fax-supplier">المورد</FormLabel>
        <Combobox {...COMBOBOX_PROPS} aria-labelledby="fax-supplier" options={suppliers.options} value={supplierId}
          placeholder="اختر المورد…" onChange={setSupplierId} disabled={importing} />
      </Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Button variant="outlined" disabled={importing} onClick={() => fileInput.current?.click()}>
          اختيار ملف الفاكس
        </Button>
        <Typography color={file ? 'text.primary' : 'text.secondary'} noWrap>
          {file ? <bdi>{file.name}</bdi> : 'لم يُختر ملف'}
        </Typography>
        <input ref={fileInput} type="file" hidden
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            // The same file chosen again (after fixing it) is a change too
            event.target.value = '';
          }} />
      </Stack>
      <Box>
        <Button variant="contained" disabled={importing || supplierId == null || file == null} onClick={importFile}>
          {importing ? 'جارٍ الاستيراد…' : 'استيراد'}
        </Button>
      </Box>
    </Stack>
  </Box>;
}

/** An imported fax: its lines, and matching the one clicked to our product. */
function FaxPage({ faxId, repeatedCodes, onNewFax }) {
  const { csrfFetch } = useContext(AuthContext);
  const confirm = useConfirm();
  const permissions = usePermissions();
  const mayMatch = permissions.has(`PUT ${API}/{id}/lines/{lineId}/product`);
  const url = `${API}/${faxId}`;
  const { data: fax, error: loadError, mutate } = useSWR(url, fetchJson, { revalidateOnFocus: false });
  const products = useOptions('products');
  const [filter, setFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);
  const [productId, setProductId] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [sending, setSending] = useState(false);

  const lines = fax?.lines ?? [];
  const selected = lines.find((line) => line.id === selectedId) ?? null;
  const shownLines = lines.filter(FILTERS.find((option) => option.value === filter).keeps);
  const unmatchedCount = lines.filter(FILTERS.find((option) => option.value === 'unmatched').keeps).length;
  const ignoredCount = lines.filter((line) => line.ignored).length;
  const priceDiffersCount = lines.filter((line) => line.priceDiffers).length;

  const select = (line) => {
    setErrorMessage(null);
    setSelectedId(line?.id ?? null);
    setProductId(line?.productId ?? null);
  };

  /** The next unmatched line after this one, in the grid's order; none when there's no other. */
  const nextUnmatched = (updatedLines, afterId) => {
    const shown = updatedLines.filter(FILTERS.find((option) => option.value === filter).keeps);
    const start = shown.findIndex((line) => line.id === afterId);
    return [...shown.slice(start + 1), ...shown.slice(0, Math.max(start, 0))]
      .find((line) => line.productId == null && !line.ignored) ?? null;
  };

  const match = async (chosenProductId) => {
    setErrorMessage(null);
    setSending(true);
    try {
      const updated = await sendForJson(csrfFetch, `${url}/lines/${selected.id}/product`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: chosenProductId }),
      }, setErrorMessage);
      if (updated) {
        await mutate(updated, { revalidate: false });
        select(chosenProductId == null ? updated.lines.find((line) => line.id === selected.id)
          : nextUnmatched(updated.lines, selected.id));
      }
    } finally {
      setSending(false);
    }
  };

  const deleteFax = async () => {
    if (!await confirm({
      title: `حذف الفاكس رقم ${faxId}؟`,
      message: 'تُحذف أصنافه من الفاكسات؛ أكواد المورد التي أضافها وربطها بأصنافنا تبقى.',
      confirmLabel: 'حذف',
      color: 'error',
    })) {
      return;
    }
    setSending(true);
    try {
      if (await sendForJson(csrfFetch, url, { method: 'DELETE' }, setErrorMessage)) {
        onNewFax();
      }
    } finally {
      setSending(false);
    }
  };

  const rowStyleOf = (line) => {
    if (line.id === selectedId) {
      return SELECTED_ROW;
    }
    return line.priceDiffers ? PRICE_DIFFERS_ROW : undefined;
  };

  return <DocumentWindow>
    {loadError && <Alert severity="error">{loadError.message}</Alert>}
    {products.error && <Alert severity="error">{products.error.message}</Alert>}
    {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}
    {fax && <>
      <Stack direction="row" spacing={3} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Typography variant="h6">فاكس رقم {fax.id}</Typography>
        <Typography>المورد: <b>{fax.supplierName}</b></Typography>
        {fax.fileName && <Typography>الملف: <bdi>{fax.fileName}</bdi></Typography>}
        <Typography color="text.secondary">
          استورده {fax.importedBy} في <bdi dir="ltr">{shownDateTime(fax.importedAt)}</bdi>
        </Typography>
        <Box sx={{ flex: 1 }} />
        {permissions.has(`POST ${API}`) && <Button size="small" variant="outlined" disabled={sending}
          onClick={onNewFax}>استيراد فاكس آخر</Button>}
        {permissions.has(`DELETE ${API}/{id}`) && <Button size="small" color="error" disabled={sending}
          onClick={deleteFax}>حذف الفاكس</Button>}
      </Stack>

      {repeatedCodes.length > 0 && <Alert severity="warning">
        أكواد مكررة في الملف، أُخذ من كل منها الصف ذو الخصم الأعلى: <bdi>{repeatedCodes.join('، ')}</bdi>
      </Alert>}
      {unmatchedCount > 0 && mayMatch && <Alert severity="info">
        {unmatchedCount} كود غير مربوط بأصنافنا: اضغط على سطره لربطه، أو اتركه لوقت لاحق؛ يبقى محفوظاً ويُربط من هنا أو
        من صفحة «ربط أكواد الموردين» (مع اقتراح الصنف)، فيُربط في كل الفاكسات.
      </Alert>}

      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <ToggleButtonGroup size="small" exclusive value={filter}
          onChange={(event, value) => value && setFilter(value)}>
          {FILTERS.map((option) => <ToggleButton key={option.value} value={option.value}>
            {option.label}
            {option.value === 'unmatched' && ` (${unmatchedCount})`}
            {option.value === 'ignored' && ` (${ignoredCount})`}
            {option.value === 'priceDiffers' && ` (${priceDiffersCount})`}
            {option.value === 'all' && ` (${lines.length})`}
          </ToggleButton>)}
        </ToggleButtonGroup>
      </Stack>

      {selected && <MatchPanel line={selected} products={products.options} productId={productId}
        onProductChange={setProductId} sending={sending} onMatch={match} onClose={() => select(null)} />}

      <LinesGrid rows={shownLines} columnDefs={COLUMNS} readOnly={!mayMatch} onEdit={select} rowStyleOf={rowStyleOf}
        emptyText="لا توجد أصناف بهذا الاختيار" />
    </>}
  </DocumentWindow>;
}

/** The line clicked: our product its code is, chosen and saved (or the code unmatched). */
function MatchPanel({ line, products, productId, onProductChange, sending, onMatch, onClose }) {
  const changed = productId !== line.productId;
  return <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', p: 1,
    border: 1, borderColor: 'divider', borderRadius: 1 }}>
    <Typography sx={{ minWidth: 220 }}>
      كود <b><bdi>{line.code}</bdi></b>{line.name && <> — <bdi>{line.name}</bdi></>}
    </Typography>
    <Box sx={{ width: 380 }}>
      <Combobox {...COMBOBOX_PROPS} aria-label="الصنف عندنا" options={products} value={productId}
        placeholder="اختر الصنف عندنا…" onChange={onProductChange} disabled={sending} clearable />
    </Box>
    <Button variant="contained" size="small" disabled={sending || productId == null || !changed}
      onClick={() => onMatch(productId)}>ربط</Button>
    {line.productId != null && <Button size="small" color="warning" disabled={sending}
      onClick={() => onMatch(null)}>إلغاء الربط</Button>}
    <Button size="small" disabled={sending} onClick={onClose}>إغلاق</Button>
  </Stack>;
}
