'use client';

import SearchIcon from '@mui/icons-material/Search';
import { Alert, Box, Button, Container, Stack, TextField, Typography } from '@mui/material';
import dayjs from 'dayjs';
import { useRef, useState } from 'react';
import { formatAmount } from './document/amounts';
import { PacketsFields } from './document/PacketsFields';
import { parseWholeUnits } from '@/utils/decimals';
import { fetchJson } from '@/utils/fetchJson';

/*
 * The warehouse's packets screen (تسجيل عدد الطرود): a sales invoice found by its number, its customer, warehouse and
 * total shown to check it's the right one, and its packets entered (PacketsFields). Once they're saved the number field
 * is ready for the next invoice.
 */

const STATUS_LABELS = { DRAFT: 'مسودة (الأصناف)', BATCHES: 'مسودة (التشغيلات)', POSTED: 'مُرحَّلة' };

const shownDateTime = (value) => (value ? dayjs(value).format('DD/MM/YYYY HH:mm') : '—');

export default function PacketsForm() {
  const [number, setNumber] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [error, setError] = useState(null);
  const [savedMessage, setSavedMessage] = useState(null);
  const [finding, setFinding] = useState(false);
  const numberRef = useRef(null);

  const find = async () => {
    setSavedMessage(null);
    const id = parseWholeUnits(number);
    if (id == null) {
      setInvoice(null);
      setError('اكتب رقم فاتورة المبيعات');
      return;
    }
    setFinding(true);
    try {
      setInvoice(await fetchJson(`/api/sales-invoices/${id}/packets`));
      setError(null);
    } catch (findError) {
      setInvoice(null);
      setError(findError.message);
    } finally {
      setFinding(false);
    }
  };

  const saved = (answer) => {
    setSavedMessage(`حُفظت طرود الفاتورة رقم ${answer.id}: ${answer.packets} طرد، ${answer.refrigeratedPackets} ثلاجة`);
    setInvoice(null);
    setNumber('');
    numberRef.current?.focus();
  };

  return <Container maxWidth="sm">
    <Stack spacing={2} sx={{ p: 1 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <TextField size="small" label="رقم فاتورة المبيعات" value={number} inputRef={numberRef} autoFocus
          onChange={(event) => setNumber(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              find();
            }
          }}
          slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr' } }} />
        <Button variant="contained" startIcon={<SearchIcon />} disabled={finding} onClick={find}>عرض</Button>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}
      {savedMessage && <Alert severity="success">{savedMessage}</Alert>}

      {invoice && <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}>
        <Stack spacing={1}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            فاتورة مبيعات رقم {invoice.id} · {STATUS_LABELS[invoice.status] ?? invoice.status}
          </Typography>
          <Typography variant="body2">العميل: {invoice.customerName}</Typography>
          <Typography variant="body2">المخزن: {invoice.warehouseName}</Typography>
          <Typography variant="body2">
            الإجمالي: <bdi style={{ direction: 'ltr' }}>{formatAmount(invoice.total)}</bdi>
            {' · '}{invoice.postedAt ? `رُحّلت ${shownDateTime(invoice.postedAt)}`
              : `أُنشئت ${shownDateTime(invoice.createdAt)}`}
          </Typography>
          {invoice.mayEnter
            ? <PacketsFields key={invoice.id} invoiceId={invoice.id} saved={invoice} onSaved={saved} autoFocus />
            : <Alert severity="info">
              عدد الطرود يُسجَّل بعد انتقال الفاتورة إلى مرحلة التشغيلات أو بعد ترحيلها
            </Alert>}
        </Stack>
      </Box>}
    </Stack>
  </Container>;
}
