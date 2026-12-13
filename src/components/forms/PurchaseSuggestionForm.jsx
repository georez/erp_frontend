'use client';

import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import {
  Alert, Box, Button, Checkbox, FormControlLabel, IconButton, Paper, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from '@mui/material';
import useSWR from 'swr';
import { Big } from 'bigdecimal.js';
import { useContext, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { Combobox } from '@/components/ui/ComboBox2';
import { parseWholeUnits, toAsciiDigits } from '@/utils/decimals';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { sendOrShowError } from '@/utils/sendOrShowError';
import { usePermissions } from '@/utils/usePermissions';
import { openLinkOnPlainClick, useOpenLink } from '@/utils/useOpenLink';
import { COMBOBOX_PROPS, useOptions } from './document/comboboxOptions';

const API = '/api/purchase-suggestions';
const FAX_DAYS = 7;
// "All warehouses" in the scope's combobox
const ALL_WAREHOUSES = 0;
const KINDS = { BEST: 'أعلى خصم في المدة', LATEST: 'آخر خصم', NONE: 'لم يُشترَ' };
const LEVELS = { MIN: 'الأدنى', MAX: 'الأقصى' };
const NUMBER_CELL = { whiteSpace: 'nowrap' };

/** A number (or date-time) shown left to right, so a minus sign stays in front: the page's RTL style plugin
 * would flip a cell's own direction. */
const Ltr = ({ children }) => <bdi dir="ltr">{children}</bdi>;

/** A date-time as the backend sends it, to the minute. */
const shownDateTime = (value) => (value ? value.replace('T', ' ').slice(0, 16) : '');

/** Whether a date-time the backend sent is today, in the browser's time. */
const isToday = (value) => value?.slice(0, 10) === new Date().toLocaleDateString('en-CA');

const invoiceUrl = (id) => `/dashboard/purchase-invoice?formTitle=${encodeURIComponent('فاتورة مشتريات')}`
  + `&invoiceId=${id}`;

/**
 * What to buy from the faxes (/api/purchase-suggestions): the faxes are chosen in the order they count (of equal
 * discounts, the earlier one's offer is taken), and a warehouse or all of them; the suggestion shows each supplier's
 * products with the rule that applied and what to buy, which may be changed; the lines kept become one draft purchase
 * invoice per supplier.
 */
export default function PurchaseSuggestionForm() {
  const { csrfFetch } = useContext(AuthContext);
  const permissions = usePermissions();
  const { data: faxes, error: faxesError } = useSWR(`${API}/faxes?days=${FAX_DAYS}`, fetchJson,
    { revalidateOnFocus: false });
  const warehouses = useOptions('warehouses');
  const [chosenFaxIds, setChosenFaxIds] = useState([]);
  const [scope, setScope] = useState(ALL_WAREHOUSES);
  const [suggestion, setSuggestion] = useState(null);
  const [drafts, setDrafts] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [sending, setSending] = useState(false);

  /** Sends a request and answers with its JSON; null (the error shown) when it's refused or fails. */
  const send = async (url, body) => {
    setErrorMessage(null);
    setSending(true);
    try {
      const response = await sendOrShowError(() => csrfFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }), setErrorMessage);
      if (!response) {
        return null;
      }
      if (!response.ok) {
        setErrorMessage(await readErrorMessage(response));
        return null;
      }
      return response.json();
    } finally {
      setSending(false);
    }
  };

  const calculate = async () => {
    const calculated = await send(`${API}/calculate`, {
      faxIds: chosenFaxIds, warehouseId: scope === ALL_WAREHOUSES ? null : scope,
    });
    if (calculated) {
      setSuggestion(calculated);
      setDrafts(null);
    }
  };

  /**
   * The lines go back as the suggestion sent them, with the quantity chosen: each draft line records its decision as
   * shown (the backend signed them; a line out of date is refused, and the suggestion is calculated again).
   */
  const createDrafts = async (warehouseId, lines) => {
    const created = await send(`${API}/drafts`, {
      warehouseId, suggestionWarehouseId: suggestion.warehouseId, calculatedAt: suggestion.calculatedAt, lines,
    });
    if (created) {
      setDrafts(created);
    }
  };

  const scopeOptions = [{ value: ALL_WAREHOUSES, label: 'كل المخازن' }, ...warehouses.options];

  return <Box sx={{ height: '100%', overflow: 'auto', p: 2, boxSizing: 'border-box' }}>
    <Stack spacing={2}>
      <Typography variant="h6">اقتراح الشراء</Typography>
      {(faxesError || warehouses.error) && <Alert severity="error">
        {(faxesError ?? warehouses.error).message}
      </Alert>}
      {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}

      {faxes && <FaxChooser faxes={faxes} chosen={chosenFaxIds} onChange={setChosenFaxIds} />}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Typography>الحدود والرصيد في:</Typography>
        <Box sx={{ width: 280 }}>
          <Combobox {...COMBOBOX_PROPS} aria-label="المخزن" options={scopeOptions} value={scope}
            onChange={(value) => setScope(value ?? ALL_WAREHOUSES)} />
        </Box>
        <Button variant="contained" disabled={sending || chosenFaxIds.length === 0} onClick={calculate}>
          {sending && !suggestion ? 'جارٍ الحساب…' : 'احسب الاقتراح'}
        </Button>
      </Stack>

      {suggestion && <SuggestionResult key={JSON.stringify([suggestion.faxIds, suggestion.warehouseId])}
        suggestion={suggestion} warehouses={warehouses.options} sending={sending} drafts={drafts}
        onCreateDrafts={permissions.has(`POST ${API}/drafts`) ? createDrafts : undefined} />}
    </Stack>
  </Box>;
}

/** The faxes of the last days to choose from, and the order the chosen ones count in. */
function FaxChooser({ faxes, chosen, onChange }) {
  const toggle = (faxId) => onChange(chosen.includes(faxId)
    ? chosen.filter((id) => id !== faxId) : [...chosen, faxId]);
  const move = (faxId, step) => {
    const index = chosen.indexOf(faxId);
    const next = [...chosen];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };
  const todays = faxes.filter((fax) => isToday(fax.importedAt)).map((fax) => fax.id);
  const byId = Object.fromEntries(faxes.map((fax) => [fax.id, fax]));

  return <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
    <Paper variant="outlined" sx={{ p: 1, flex: 2, minWidth: 420 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', flex: 1 }}>
          فاكسات آخر {FAX_DAYS} أيام
        </Typography>
        <Button size="small" disabled={todays.length === 0} onClick={() => onChange(todays)}>فاكسات اليوم</Button>
        <Button size="small" disabled={chosen.length === 0} onClick={() => onChange([])}>إلغاء الاختيار</Button>
      </Stack>
      {faxes.length === 0
        ? <Typography color="text.secondary">لا توجد فاكسات في هذه المدة.</Typography>
        : <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell padding="checkbox" />
              <TableCell>الفاكس</TableCell>
              <TableCell>المورد</TableCell>
              <TableCell>استُورد</TableCell>
              <TableCell>الأصناف</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {faxes.map((fax) => <TableRow key={fax.id} hover onClick={() => toggle(fax.id)} sx={{ cursor: 'pointer' }}>
              <TableCell padding="checkbox"><Checkbox size="small" checked={chosen.includes(fax.id)} /></TableCell>
              <TableCell>{fax.id}</TableCell>
              <TableCell>{fax.supplierName}</TableCell>
              <TableCell sx={NUMBER_CELL}><Ltr>{shownDateTime(fax.importedAt)}</Ltr></TableCell>
              <TableCell>{fax.lineCount}</TableCell>
            </TableRow>)}
          </TableBody>
        </Table>}
    </Paper>
    <Paper variant="outlined" sx={{ p: 1, flex: 1, minWidth: 280 }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>ترتيب الأولوية</Typography>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>
        عند تساوي الخصم يؤخذ عرض الفاكس الأعلى في الترتيب.
      </Typography>
      {chosen.length === 0
        ? <Typography color="text.secondary">اختر فاكساً أو أكثر.</Typography>
        : chosen.map((faxId, index) => <Stack key={faxId} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography sx={{ width: 24 }}>{index + 1}.</Typography>
          <Typography sx={{ flex: 1 }}>فاكس {faxId} — {byId[faxId]?.supplierName}</Typography>
          <IconButton size="small" aria-label="أعلى" disabled={index === 0} onClick={() => move(faxId, -1)}>
            <ArrowUpwardIcon fontSize="small" />
          </IconButton>
          <IconButton size="small" aria-label="أسفل" disabled={index === chosen.length - 1}
            onClick={() => move(faxId, 1)}>
            <ArrowDownwardIcon fontSize="small" />
          </IconButton>
        </Stack>)}
    </Paper>
  </Stack>;
}

/** The difference shown with its sign, left to right: "+5", "-2", "0" (no sign); empty for none. */
const signed = (value) => (value == null ? '' : `${Big(value).signum() > 0 ? '+' : ''}${value}`);

/**
 * The suggestion by supplier: each line kept (ticked) with the quantity to buy, which may be changed; then the drafts.
 * A line starts ticked when there's something to buy. Without onCreateDrafts (no permission to) it's only shown.
 */
function SuggestionResult({ suggestion, warehouses, sending, drafts, onCreateDrafts }) {
  const openLink = useOpenLink();
  const lines = suggestion.suppliers.flatMap((supplier) => supplier.lines);
  // What's kept of each line: whether it's ticked, and its quantity as typed
  const [kept, setKept] = useState(() => Object.fromEntries(lines.map((line) => [line.faxLineId, {
    ticked: Big(line.quantity).signum() > 0, quantity: line.quantity,
  }])));
  const [showAll, setShowAll] = useState(false);
  const [receivingWarehouse, setReceivingWarehouse] = useState(suggestion.warehouseId);

  const keep = (faxLineId, changes) => setKept((previous) => ({
    ...previous, [faxLineId]: { ...previous[faxLineId], ...changes },
  }));
  const tickedLines = lines.filter((line) => kept[line.faxLineId].ticked);
  // A ticked line buys at least one unit: a whole number of at most 18 digits, as the backend takes quantities
  const badQuantity = tickedLines.some((line) => {
    const units = parseWholeUnits(kept[line.faxLineId].quantity);
    return units == null || Big(units).signum() === 0;
  });
  const shown = (line) => showAll || Big(line.quantity).signum() > 0 || kept[line.faxLineId].ticked;

  return <Stack spacing={2}>
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>الاقتراح</Typography>
      <FormControlLabel label="إظهار الأصناف التي لا يُقترح شراؤها" control={<Checkbox size="small" checked={showAll}
        onChange={(event) => setShowAll(event.target.checked)} />} />
    </Stack>
    {suggestion.suppliers.length === 0 && <Typography color="text.secondary">
      لا تعرض الفاكسات المختارة أصنافاً مربوطة بأصنافنا.
    </Typography>}
    {suggestion.suppliers.map((supplier) => {
      const supplierLines = supplier.lines.filter(shown);
      return <Paper key={supplier.supplierId} variant="outlined" sx={{ p: 1 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
          {supplier.supplierName} — {supplier.lines.filter((line) => kept[line.faxLineId].ticked).length} صنف
          للشراء من {supplier.lines.length} معروض
        </Typography>
        {supplierLines.length === 0
          ? <Typography color="text.secondary">لا يُقترح شراء شيء من هذا المورد.</Typography>
          : <SupplierLines lines={supplierLines} kept={kept} keep={keep} />}
      </Paper>;
    })}

    {lines.length > 0 && onCreateDrafts && <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      {suggestion.warehouseId == null && <Box sx={{ width: 280 }}>
        <Combobox {...COMBOBOX_PROPS} aria-label="المخزن المستلم" placeholder="المخزن الذي تدخله البضاعة…"
          options={warehouses} value={receivingWarehouse} onChange={setReceivingWarehouse} />
      </Box>}
      <Button variant="contained" disabled={sending || tickedLines.length === 0 || badQuantity
        || receivingWarehouse == null}
        onClick={() => onCreateDrafts(receivingWarehouse, tickedLines.map((line) => ({
          line, quantity: kept[line.faxLineId].quantity,
        })))}>
        إنشاء مسودات فواتير المشتريات ({tickedLines.length} صنف)
      </Button>
      {badQuantity && <Typography color="error">الكمية عدد صحيح من 1 فأكثر</Typography>}
    </Stack>}

    {drafts && <Alert severity="success">
      أُنشئت {drafts.length} مسودة فاتورة مشتريات:{' '}
      {drafts.map((draft, index) => <span key={draft.invoiceId}>
        {index > 0 && '، '}
        <a href={invoiceUrl(draft.invoiceId)} target="_blank" rel="noopener noreferrer"
          onClick={(event) => openLinkOnPlainClick(event, openLink, invoiceUrl(draft.invoiceId), 'فاتورة مشتريات')}>
          الفاتورة {draft.invoiceId}
        </a> ({draft.supplierName}، {draft.lineCount} صنف)
      </span>)}
      . أكملها ورحّلها من نافذة فاتورة المشتريات عند وصول البضاعة.
    </Alert>}

    {suggestion.notOffered.length > 0 && <NotOffered products={suggestion.notOffered} />}
  </Stack>;
}

function SupplierLines({ lines, kept, keep }) {
  return <Table size="small">
    <TableHead>
      <TableRow>
        <TableCell padding="checkbox" />
        <TableCell>الصنف</TableCell>
        <TableCell>كود المورد</TableCell>
        <TableCell>الفاكس</TableCell>
        <TableCell>خصم الفاكس</TableCell>
        <TableCell>خصم الشراء</TableCell>
        <TableCell>الفرق</TableCell>
        <TableCell>نادر / حيوي</TableCell>
        <TableCell>القاعدة</TableCell>
        <TableCell>المستهدف</TableCell>
        <TableCell>المتاح</TableCell>
        <TableCell>في مسودات المشتريات</TableCell>
        <TableCell>الكمية</TableCell>
      </TableRow>
    </TableHead>
    <TableBody>
      {lines.map((line) => <TableRow key={line.faxLineId}>
        <TableCell padding="checkbox">
          <Checkbox size="small" checked={kept[line.faxLineId].ticked}
            onChange={(event) => keep(line.faxLineId, { ticked: event.target.checked })} />
        </TableCell>
        <TableCell>{line.productName}</TableCell>
        <TableCell><bdi>{line.supplierCode}</bdi></TableCell>
        <TableCell>{line.faxId}</TableCell>
        <TableCell sx={NUMBER_CELL}><Ltr>{line.faxDiscount}%</Ltr></TableCell>
        <TableCell>
          {line.purchaseDiscount != null && <Ltr>{line.purchaseDiscount}%</Ltr>}
          <Typography variant="caption" color="text.secondary" component="div">
            {KINDS[line.purchaseDiscountKind]}
          </Typography>
        </TableCell>
        <TableCell sx={NUMBER_CELL}><Ltr>{signed(line.difference)}</Ltr></TableCell>
        <TableCell>{line.scarce ? 'نادر' : '—'} / {line.vital ? 'حيوي' : '—'}</TableCell>
        <TableCell>
          {line.ruleId == null
            ? <Typography variant="body2" color="error">لا قاعدة</Typography>
            : <>
              <Ltr>{line.factor}</Ltr> × الحد {LEVELS[line.level]} (<Ltr>{line.levelQuantity}</Ltr>)
              <Typography variant="caption" color="text.secondary" component="div">
                القاعدة رقم {line.ruleId}
              </Typography>
            </>}
        </TableCell>
        <TableCell sx={NUMBER_CELL}><Ltr>{line.target}</Ltr></TableCell>
        <TableCell sx={NUMBER_CELL}><Ltr>{line.freeStock}</Ltr></TableCell>
        <TableCell sx={NUMBER_CELL}><Ltr>{line.orderedQuantity}</Ltr></TableCell>
        <TableCell>
          <TextField size="small" value={kept[line.faxLineId].quantity} sx={{ width: 90 }}
            disabled={!kept[line.faxLineId].ticked}
            slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'numeric', 'aria-label': `كمية ${line.productName}` } }}
            onChange={(event) => keep(line.faxLineId, { quantity: toAsciiDigits(event.target.value).trim() })} />
        </TableCell>
      </TableRow>)}
    </TableBody>
  </Table>;
}

/**
 * The products whose expected stock (free + on purchase drafts) is under their maximum that none of the chosen faxes
 * offers, as the shortages report lists them.
 */
function NotOffered({ products }) {
  return <Paper variant="outlined" sx={{ p: 1 }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
      نواقص لا تعرضها الفاكسات المختارة ({products.length})
    </Typography>
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>الصنف</TableCell>
          <TableCell>المتاح</TableCell>
          <TableCell>في مسودات المشتريات</TableCell>
          <TableCell>المتاح + المطلوب</TableCell>
          <TableCell>الحد الأدنى</TableCell>
          <TableCell>الحد الأقصى</TableCell>
          <TableCell>تحت الحد الأدنى</TableCell>
          <TableCell>نادر / حيوي</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {products.map((product) => <TableRow key={product.productId}>
          <TableCell>{product.productName}</TableCell>
          <TableCell sx={NUMBER_CELL}><Ltr>{product.freeStock}</Ltr></TableCell>
          <TableCell sx={NUMBER_CELL}><Ltr>{product.orderedQuantity}</Ltr></TableCell>
          <TableCell sx={NUMBER_CELL}><Ltr>{product.expectedStock}</Ltr></TableCell>
          <TableCell sx={NUMBER_CELL}><Ltr>{product.minQuantity}</Ltr></TableCell>
          <TableCell sx={NUMBER_CELL}><Ltr>{product.maxQuantity}</Ltr></TableCell>
          <TableCell>{product.belowMin ? 'نعم' : '—'}</TableCell>
          <TableCell>{product.scarce ? 'نادر' : '—'} / {product.vital ? 'حيوي' : '—'}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </Paper>;
}
