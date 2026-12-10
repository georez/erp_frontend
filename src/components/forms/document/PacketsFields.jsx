'use client';

import SaveIcon from '@mui/icons-material/Save';
import { Button, Stack, TextField, Typography } from '@mui/material';
import { useContext, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { parseWholeUnits } from '@/utils/decimals';
import { readErrorMessage } from '@/utils/fetchJson';
import { sendOrShowError } from '@/utils/sendOrShowError';
import { usePermissions } from '@/utils/usePermissions';

/*
 * How many packets a sales invoice's goods went out in, and how many of them from the refrigerator: entered by the
 * warehouse once the invoice is in its batches phase, and changed after posting as it counts again. Whole numbers from
 * 0, not both 0. On the invoice's window and on the packets screen (PacketsForm); printed on the invoice.
 */

export const SAVE_PACKETS = 'PUT /api/sales-invoices/{id}/packets';

const packetsUrl = (invoiceId) => `/api/sales-invoices/${invoiceId}/packets`;

// The backend's numeric(10, 0)
const MAX_COUNT_DIGITS = 10;

/** A count as typed (Arabic digits too): a whole number from 0, up to 10 digits, as text; or null. */
const parseCount = (text) => {
  const count = parseWholeUnits(text);
  return count != null && count.length <= MAX_COUNT_DIGITS ? count : null;
};

/**
 * The two counts and their save button; read only for a user who may not save them (SAVE_PACKETS).
 *
 * @param invoiceId the invoice
 * @param saved     { packets, refrigeratedPackets }: what the invoice has (null for none)
 * @param onSaved   (answer) => after a save: the backend's answer (the packets screen's invoice)
 * @param autoFocus focus the first count (the packets screen, once an invoice is found)
 */
export function PacketsFields({ invoiceId, saved, onSaved, autoFocus = false }) {
  const { csrfFetch } = useContext(AuthContext);
  const permissions = usePermissions();
  const mayEdit = permissions.has(SAVE_PACKETS);
  // What's typed, until it's saved; null: the invoice's
  const [typed, setTyped] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const shown = typed ?? {
    packets: saved.packets ?? '', refrigeratedPackets: saved.refrigeratedPackets ?? '',
  };
  const edit = (field) => (event) => {
    setTyped({ ...shown, [field]: event.target.value });
    setError(null);
  };

  const save = async () => {
    const packets = parseCount(shown.packets);
    const refrigeratedPackets = parseCount(shown.refrigeratedPackets);
    if (packets == null || refrigeratedPackets == null) {
      setError('اكتب العددين أعداداً صحيحة، 0 أو أكبر');
      return;
    }
    if (Number(packets) + Number(refrigeratedPackets) === 0) {
      setError('عدد الطرود وعدد طرود الثلاجة لا يكونان صفراً معاً');
      return;
    }
    setSaving(true);
    try {
      const response = await sendOrShowError(() => csrfFetch(packetsUrl(invoiceId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packets, refrigeratedPackets }),
      }), setError);
      if (!response) {
        return;
      }
      if (!response.ok) {
        setError(await readErrorMessage(response));
        return;
      }
      const answer = await response.json();
      setTyped(null);
      await onSaved?.(answer);
    } finally {
      setSaving(false);
    }
  };

  const unchanged = typed == null || (typed.packets === (saved.packets ?? '')
    && typed.refrigeratedPackets === (saved.refrigeratedPackets ?? ''));
  const countField = (field, label, focus) => <TextField size="small" label={label} value={shown[field]}
    onChange={edit(field)} disabled={!mayEdit || saving} autoFocus={focus} sx={{ width: 150 }}
    onKeyDown={(event) => {
      if (event.key === 'Enter') {
        save();
      }
    }}
    slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr', maxLength: 10 } }} />;

  return <Stack spacing={0.5} sx={{ flexShrink: 0 }}>
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      {countField('packets', 'عدد الطرود', autoFocus)}
      {countField('refrigeratedPackets', 'عدد طرود الثلاجة', false)}
      {mayEdit && <Button variant="outlined" startIcon={<SaveIcon />} disabled={saving || unchanged} onClick={save}>
        حفظ الطرود
      </Button>}
    </Stack>
    {error && <Typography variant="caption" color="error">{error}</Typography>}
  </Stack>;
}
