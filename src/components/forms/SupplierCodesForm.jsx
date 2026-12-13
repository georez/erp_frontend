'use client';

import {
  Alert, Box, Button, FormLabel, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { AgGridProvider, AgGridReact } from 'ag-grid-react';
import { AllCommunityModule } from 'ag-grid-community';
import { Big } from 'bigdecimal.js';
import useSWR from 'swr';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { Combobox } from '@/components/ui/ComboBox2';
import { useToast } from '@/components/ui/Toasts';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { openLinkOnPlainClick, useOpenLink } from '@/utils/useOpenLink';
import { usePermissions } from '@/utils/usePermissions';
import { COMBOBOX_PROPS, useOptions } from './document/comboboxOptions';
import { ProductField } from './document/EntryFields';
import { formatAmount, GAIN_COLOR, LOSS_COLOR, NUMBER_CELL } from './document/amounts';

const API = '/api/supplier-codes';
const modules = [AllCommunityModule];
// A suggestion this alike (%) or more is a strong one; the backend suggests none under 40
const STRONG_SIMILARITY = 70;
const WEAK_COLOR = '#ed6c02';
const SELECTED_ROW = { backgroundColor: '#e3f2fd' };
const MATCHED_ROW = { backgroundColor: '#edf7ed', color: '#757575' };

const VIEWS = [
  { value: 'unmatched', label: 'غير مربوطة' },
  { value: 'ignored', label: 'مستبعدة' },
];

/** A date-time as the backend sends it ("2026-11-22T08:30:00.123"), to the minute. */
const shownDateTime = (value) => (value ? value.replace('T', ' ').slice(0, 16) : '');

const faxUrl = (id) => `/dashboard/fax?formTitle=${encodeURIComponent('فاكس')}&faxId=${id}`;

/** Two prices differ (decimal text, compared exactly; none is no price). */
const pricesDiffer = (a, b) => a != null && b != null && Big(String(a)).compareTo(Big(String(b))) !== 0;

/**
 * ربط أكواد الموردين (/api/supplier-codes): the suppliers' codes not matched to our products yet, of a supplier or of
 * all, each with the product it most likely is (from its name: the backend's ProductSuggester).
 * <ul>
 *   <li>Clicking a row (or Enter on it) opens it in the box above the list, the suggestion chosen: Enter there matches
 *       it and moves on to the next one not matched, so a list is matched from the keyboard. A barcode scanned into
 *       the box picks its product, and the scanner's Enter matches it.</li>
 *   <li>The rows ticked (or all those the search leaves, from the header's box): their suggestions matched at once,
 *       ignored (a product we don't carry: it leaves the list, and later faxes don't bring it back) or deleted (with
 *       their lines on the faxes; a later fax adds a code again).</li>
 *   <li>The ignored codes are listed apart, to bring back or delete.</li>
 * </ul>
 * Rows matched here stay on the list, greyed, until it's loaded again (تحديث), so a match can be undone.
 */
export default function SupplierCodesForm() {
  const suppliers = useOptions('suppliers');
  const [supplierId, setSupplierId] = useState(null);
  const [view, setView] = useState('unmatched');
  const [search, setSearch] = useState('');

  const supplierPart = supplierId == null ? '' : `&supplierId=${supplierId}`;
  const url = `${API}?ignored=${view === 'ignored'}${supplierPart}`;
  return <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1, p: 1, boxSizing: 'border-box' }}>
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
      <Typography variant="h6">ربط أكواد الموردين</Typography>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <FormLabel id="codes-supplier">المورد</FormLabel>
        <Box sx={{ width: 260 }}>
          <Combobox {...COMBOBOX_PROPS} aria-labelledby="codes-supplier" options={suppliers.options}
            value={supplierId} placeholder="كل الموردين" onChange={setSupplierId} clearable />
        </Box>
      </Stack>
      <ToggleButtonGroup size="small" exclusive value={view} onChange={(event, value) => value && setView(value)}>
        {VIEWS.map((option) => <ToggleButton key={option.value} value={option.value}>{option.label}</ToggleButton>)}
      </ToggleButtonGroup>
      <TextField size="small" label="بحث في الكود أو الاسم" value={search} sx={{ width: 240 }}
        onChange={(event) => setSearch(event.target.value)} />
    </Stack>
    {suppliers.error && <Alert severity="error">{suppliers.error.message}</Alert>}
    {/* Another supplier or view is another list: what was done on the last one is left with it */}
    <CodesList key={url} url={url} ignoredView={view === 'ignored'} showSupplier={supplierId == null}
      search={search} />
  </Box>;
}

/** Sends a request; answers with its JSON body (or {} for none), or with the error message when it fails. */
async function send(csrfFetch, url, options) {
  try {
    const response = await csrfFetch(url, options);
    if (!response.ok) {
      return { error: await readErrorMessage(response) };
    }
    return { body: response.status === 204 ? {} : await response.json() };
  } catch {
    return { error: 'تعذر الاتصال بالخادم' };
  }
}

/** The list of codes at the url, and what's done to them. */
function CodesList({ url, ignoredView, showSupplier, search }) {
  const { csrfFetch } = useContext(AuthContext);
  const confirm = useConfirm();
  const showError = useToast();
  const openLink = useOpenLink();
  const permissions = usePermissions();
  const mayMatch = permissions.has(`PUT ${API}/{id}/product`);
  const products = useOptions('products');
  const { data, error: loadError, isLoading, mutate } = useSWR(url, fetchJson, { revalidateOnFocus: false });
  // Done since the list was loaded: the codes matched here, by id (the backend's SupplierCode.Matched), and those
  // ignored, brought back or deleted, which leave it
  const [matchedById, setMatchedById] = useState({});
  const [removedIds, setRemovedIds] = useState(() => new Set());
  const [currentId, setCurrentId] = useState(null);
  const [productId, setProductId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [shownCount, setShownCount] = useState(0);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(null);
  const [notice, setNotice] = useState(null);
  const gridApi = useRef(null);
  const productRef = useRef(null);

  const rows = useMemo(() => (data ?? [])
    .filter((row) => !removedIds.has(row.id))
    .map((row) => ({ ...row, matched: matchedById[row.id] ?? null })), [data, removedIds, matchedById]);
  const current = rows.find((row) => row.id === currentId) ?? null;
  const selectedRows = rows.filter((row) => selectedIds.includes(row.id) && !row.matched);
  const withSuggestion = selectedRows.filter((row) => row.suggestion);

  const open = (row) => {
    setCurrentId(row?.id ?? null);
    setProductId(row ? (row.matched?.productId ?? row.suggestion?.productId ?? null) : null);
  };

  // The box's product field takes the keyboard whenever another row is opened, and the rows are drawn again: the one
  // opened is coloured
  useEffect(() => {
    if (currentId != null) {
      productRef.current?.focus();
    }
    gridApi.current?.redrawRows();
  }, [currentId]);

  /** The next row after the current one, in the grid's order (sorted, searched), not matched; none at the end. */
  const nextRow = (matchedNow = matchedById) => {
    const shown = [];
    gridApi.current?.forEachNodeAfterFilterAndSort((node) => shown.push(node.data));
    const start = shown.findIndex((row) => row.id === currentId);
    return shown.slice(start + 1).find((row) => !matchedNow[row.id]) ?? null;
  };

  /** Matches a code to the product (none unmatches it); the message when it's refused, else none. */
  const matchOne = async (row, chosenProductId) => {
    const { body, error } = await send(csrfFetch, `${API}/${row.id}/product`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: chosenProductId }),
    });
    if (error) {
      return error;
    }
    setMatchedById((matched) => {
      const next = { ...matched };
      if (body.productId == null) {
        delete next[row.id];
      } else {
        next[row.id] = body;
      }
      return next;
    });
    gridApi.current?.getRowNode(String(row.id))?.setSelected(false);
    return null;
  };

  const matchCurrent = async () => {
    setSending(true);
    try {
      const error = await matchOne(current, productId);
      if (error) {
        showError(`تعذر ربط الكود ${current.code}`, error);
        return;
      }
      const next = nextRow({ ...matchedById, [current.id]: true });
      open(next);
      if (next) {
        gridApi.current?.ensureNodeVisible(gridApi.current.getRowNode(String(next.id)));
      }
    } finally {
      setSending(false);
    }
  };

  const unmatchCurrent = async () => {
    setSending(true);
    try {
      const error = await matchOne(current, null);
      if (error) {
        showError(`تعذر إلغاء ربط الكود ${current.code}`, error);
      } else {
        setProductId(current.suggestion?.productId ?? null);
      }
    } finally {
      setSending(false);
    }
  };

  /** Matches each of the rows ticked to its suggestion, one by one; those refused are listed in a toast. */
  const acceptSuggestions = async () => {
    setSending(true);
    setNotice(null);
    const refused = [];
    try {
      for (let index = 0; index < withSuggestion.length; index += 1) {
        setProgress({ done: index, total: withSuggestion.length });
        const row = withSuggestion[index];
        const error = await matchOne(row, row.suggestion.productId);
        if (error) {
          refused.push({ code: row.code, error });
        }
      }
    } finally {
      setProgress(null);
      setSending(false);
    }
    const matchedCount = withSuggestion.length - refused.length;
    setNotice(`رُبط ${matchedCount} كود بالصنف المقترح`);
    if (refused.length > 0) {
      showError(`تعذر ربط ${refused.length} كود`, <Box component="ul" sx={{ m: 0, pl: 0, pr: 2 }}>
        {refused.slice(0, 8).map(({ code, error }) => <li key={code}><bdi>{code}</bdi>: {error}</li>)}
        {refused.length > 8 && <li>و{refused.length - 8} غيرها</li>}
      </Box>);
    }
  };

  /** Takes the rows off the list once the backend has ignored, brought back or deleted them. */
  const removeRows = (ids) => {
    setRemovedIds((removed) => new Set([...removed, ...ids]));
    setSelectedIds([]);
    if (ids.includes(currentId)) {
      open(null);
    }
  };

  const setIgnored = async (ignored) => {
    const ids = selectedRows.map((row) => row.id);
    setSending(true);
    setNotice(null);
    try {
      const { error } = await send(csrfFetch, `${API}/ignored`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, ignored }),
      });
      if (error) {
        showError(ignored ? 'تعذر الاستبعاد' : 'تعذر الإرجاع', error);
        return;
      }
      removeRows(ids);
      setNotice(ignored ? `استُبعد ${ids.length} كود؛ تجدها في «مستبعدة»`
        : `أُرجع ${ids.length} كود إلى الأكواد غير المربوطة`);
    } finally {
      setSending(false);
    }
  };

  const deleteSelected = async () => {
    const ids = selectedRows.map((row) => row.id);
    if (!await confirm({
      title: `حذف ${ids.length} كود؟`,
      message: 'تُحذف الأكواد وأسطرها من الفاكسات التي وردت فيها (تبقى الفاكسات). إن جاء أحدها في فاكس لاحق أُضيف من جديد'
        + ' غير مربوط؛ لإبعاده نهائياً استخدم «استبعاد» بدلاً من الحذف.',
      confirmLabel: 'حذف',
      color: 'error',
    })) {
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      const { error } = await send(csrfFetch, `${API}/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids }),
      });
      if (error) {
        showError('تعذر الحذف', error);
        return;
      }
      removeRows(ids);
      setNotice(`حُذف ${ids.length} كود`);
    } finally {
      setSending(false);
    }
  };

  const reload = () => {
    setMatchedById({});
    setRemovedIds(new Set());
    setSelectedIds([]);
    setNotice(null);
    open(null);
    mutate();
  };

  const columnDefs = useMemo(() => [
    { field: 'supplierName', headerName: 'المورد', minWidth: 120, flex: 1, hide: !showSupplier },
    { field: 'code', headerName: 'كود المورد', minWidth: 100, flex: 1, cellStyle: NUMBER_CELL },
    { field: 'name', headerName: 'اسم الصنف عند المورد', minWidth: 180, flex: 2 },
    {
      field: 'publicPrice', headerName: 'سعر الجمهور عند المورد', minWidth: 90, flex: 1, cellStyle: NUMBER_CELL,
      valueFormatter: ({ value }) => formatAmount(value),
    },
    ...(ignoredView ? [] : [
      {
        colId: 'suggestion', headerName: 'الصنف المقترح', minWidth: 180, flex: 2,
        valueGetter: ({ data: row }) => row.suggestion?.productName ?? '',
      },
      {
        colId: 'similarity', headerName: 'التشابه %', width: 95, cellStyle: ({ value }) => ({
          ...NUMBER_CELL,
          color: value >= STRONG_SIMILARITY ? GAIN_COLOR : WEAK_COLOR,
        }),
        valueGetter: ({ data: row }) => row.suggestion?.similarityPercent ?? null,
      },
      {
        colId: 'suggestionPrice', headerName: 'سعر الجمهور للمقترح', minWidth: 90, flex: 1,
        valueGetter: ({ data: row }) => row.suggestion?.publicPrice ?? null,
        valueFormatter: ({ value }) => formatAmount(value),
        // Both ways: the grid keeps a style a cell had until it's given another
        cellStyle: ({ value, data: row }) => ({
          ...NUMBER_CELL,
          color: pricesDiffer(value, row.publicPrice) ? LOSS_COLOR : 'inherit',
        }),
      },
    ]),
    {
      colId: 'matched', headerName: 'رُبط بـ', minWidth: 160, flex: 2,
      valueGetter: ({ data: row }) => row.matched?.productName ?? '',
    },
    { field: 'faxCount', headerName: 'عدد الفاكسات', width: 95, cellStyle: NUMBER_CELL },
    {
      field: 'lastFaxAt', headerName: 'آخر فاكس', minWidth: 185, flex: 1,
      cellRenderer: ({ data: row }) => (row.lastFaxId == null ? '' : <a href={faxUrl(row.lastFaxId)} target="_blank"
        rel="noopener noreferrer" onClick={(event) => openLinkOnPlainClick(event, openLink, faxUrl(row.lastFaxId),
          'فاكس')}>
        رقم {row.lastFaxId} <bdi dir="ltr">{shownDateTime(row.lastFaxAt)}</bdi>
      </a>),
    },
  ], [ignoredView, showSupplier, openLink]);

  const rowSelection = useMemo(() => ({
    mode: 'multiRow',
    headerCheckbox: true,
    // The header's box ticks the rows the search leaves, not those it hides
    selectAll: 'filtered',
    enableClickSelection: false,
    isRowSelectable: (node) => !node.data?.matched,
  }), []);

  const handleRowClicked = ({ data: row, event }) => {
    // A tick or the fax's link isn't a click on the row
    if (event?.target?.closest?.('a, input, .ag-selection-checkbox')) {
      return;
    }
    if (mayMatch) {
      open(row);
    }
  };

  const rowStyleOf = ({ data: row }) => {
    if (row.id === currentId) {
      return SELECTED_ROW;
    }
    return row.matched ? MATCHED_ROW : undefined;
  };

  return <>
    {loadError && <Alert severity="error">{loadError.message}</Alert>}
    {products.error && <Alert severity="error">{products.error.message}</Alert>}
    {notice && <Alert severity="success" onClose={() => setNotice(null)}>{notice}</Alert>}

    {current && <MatchPanel row={current} ignoredView={ignoredView} products={products.options} productId={productId}
      onProductChange={setProductId} productRef={productRef} sending={sending} onMatch={matchCurrent}
      onUnmatch={unmatchCurrent} onSkip={() => open(nextRow())} onClose={() => open(null)} />}

    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
      <Typography color="text.secondary">
        {isLoading ? 'جارٍ التحميل وحساب الاقتراحات…' : `يظهر ${shownCount} من ${rows.length} كود`}
        {selectedRows.length > 0 && ` · محدد ${selectedRows.length}`}
      </Typography>
      <Box sx={{ flex: 1 }} />
      {progress && <Typography>جارٍ الربط {progress.done + 1} من {progress.total}…</Typography>}
      {!ignoredView && mayMatch && <Button size="small" variant="outlined" disabled={sending || withSuggestion.length === 0}
        onClick={acceptSuggestions}>ربط المحدد بالمقترح ({withSuggestion.length})</Button>}
      {permissions.has(`PUT ${API}/ignored`) && <Button size="small" variant="outlined"
        color={ignoredView ? 'primary' : 'warning'} disabled={sending || selectedRows.length === 0}
        onClick={() => setIgnored(!ignoredView)}>
        {ignoredView ? 'إرجاع المحدد' : 'استبعاد المحدد'} ({selectedRows.length})
      </Button>}
      {permissions.has(`POST ${API}/delete`) && <Button size="small" variant="outlined" color="error"
        disabled={sending || selectedRows.length === 0} onClick={deleteSelected}>
        حذف المحدد ({selectedRows.length})
      </Button>}
      <Button size="small" disabled={sending} onClick={reload}>تحديث</Button>
    </Stack>

    <Box sx={{ flex: 1, minHeight: 200 }}>
      <AgGridProvider modules={modules}>
        <AgGridReact
          rowData={rows}
          columnDefs={columnDefs}
          getRowId={({ data: row }) => String(row.id)}
          rowSelection={rowSelection}
          quickFilterText={search}
          onGridReady={({ api }) => {
            gridApi.current = api;
          }}
          onModelUpdated={({ api }) => setShownCount(api.getDisplayedRowCount())}
          onSelectionChanged={({ api }) => setSelectedIds(api.getSelectedRows().map((row) => row.id))}
          onRowClicked={handleRowClicked}
          onCellKeyDown={({ event, data: row }) => mayMatch && event?.key === 'Enter' && open(row)}
          // A row's style follows its own fields (matched, opened): every row is redrawn when they change
          onRowDataUpdated={({ api }) => api.redrawRows()}
          getRowStyle={rowStyleOf}
          rowStyle={mayMatch ? { cursor: 'pointer' } : undefined}
          defaultColDef={{ sortable: true, resizable: true, wrapHeaderText: true, autoHeaderHeight: true }}
          enableRtl
          enableCellTextSelection
          ensureDomOrder
          overlayNoRowsTemplate={`<span>${ignoredView ? 'لا توجد أكواد مستبعدة' : 'كل الأكواد مربوطة'}</span>`}
        />
      </AgGridProvider>
    </Box>
  </>;
}

/**
 * The code opened: our product it is, the suggestion chosen at first. Enter in the product field (or a barcode's)
 * matches it and opens the next.
 */
function MatchPanel({
  row, ignoredView, products, productId, onProductChange, productRef, sending, onMatch, onUnmatch, onSkip, onClose,
}) {
  const chosen = products.find((option) => option.value === productId) ?? null;
  const ourPrice = chosen?.detail ?? null;
  const canMatch = !sending && productId != null && productId !== row.matched?.productId;

  const handleKeyDown = (event) => {
    // In the product field, and not the Enter ComboBox2 used to pick from its open list (it prevents the default then)
    if (event.key === 'Enter' && !event.defaultPrevented && event.target === productRef.current && canMatch) {
      event.preventDefault();
      onMatch();
    }
  };

  return <Box sx={{ p: 1, border: 1, borderColor: 'primary.light', borderRadius: 1, flexShrink: 0 }}
    onKeyDown={handleKeyDown}>
    <Stack direction="row" spacing={2} sx={{ alignItems: 'baseline', flexWrap: 'wrap', mb: 1 }}>
      <Typography>كود <b><bdi>{row.code}</bdi></b>{row.name && <> — <bdi>{row.name}</bdi></>}</Typography>
      <Typography color="text.secondary">{row.supplierName}</Typography>
      <Typography>سعر الجمهور عند المورد: <b><bdi dir="ltr">{formatAmount(row.publicPrice) || '—'}</bdi></b></Typography>
      {row.suggestion && <Typography color="text.secondary">
        المقترح: <bdi>{row.suggestion.productName}</bdi> (تشابه {row.suggestion.similarityPercent}%)
      </Typography>}
    </Stack>
    <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', flexWrap: 'wrap', rowGap: 1 }}>
      <Box sx={{ width: 420, maxWidth: '100%' }}>
        <ProductField productRef={productRef} options={products} value={productId} onChange={onProductChange}
          placeholder="اختر الصنف عندنا أو امسح باركوده…" />
      </Box>
      <Typography sx={{ alignSelf: 'center', minWidth: 150,
        color: pricesDiffer(ourPrice, row.publicPrice) ? LOSS_COLOR : 'inherit' }}>
        سعرنا: <bdi dir="ltr">{formatAmount(ourPrice) || '—'}</bdi>
      </Typography>
      <Button variant="contained" size="small" disabled={!canMatch} onClick={onMatch}>ربط (Enter)</Button>
      {row.suggestion && productId !== row.suggestion.productId && <Button size="small" disabled={sending}
        onClick={() => onProductChange(row.suggestion.productId)}>المقترح</Button>}
      {row.matched && <Button size="small" color="warning" disabled={sending} onClick={onUnmatch}>
        إلغاء الربط
      </Button>}
      <Button size="small" disabled={sending} onClick={onSkip}>التالي</Button>
      <Button size="small" disabled={sending} onClick={onClose}>إغلاق</Button>
    </Stack>
    {ignoredView && <Typography variant="caption" color="text.secondary">
      ربط كود مستبعد يُرجعه.
    </Typography>}
  </Box>;
}
