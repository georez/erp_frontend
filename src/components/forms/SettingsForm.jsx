'use client';

import {
  Alert, Box, Button, Container, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, TextField,
} from '@mui/material';
import useSWR from 'swr';
import { useContext, useRef, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { errorMessageFromBody } from '@/utils/errorMessages';
import { parseWholeUnits } from '@/utils/decimals';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { sendOrShowError } from '@/utils/sendOrShowError';
import { usePermissions } from '@/utils/usePermissions';

const SETTINGS_URL = '/api/settings';
const LOGO_URL = '/api/settings/logo';
const WATERMARK_URL = '/api/settings/watermark';
// How long a sales draft may stay unchanged in its products phase: a request and permission of its own
const SALES_DRAFTS_URL = '/api/settings/sales-drafts';
// How the discount a sale gives is rounded down: a request and permission of its own
const SALES_DISCOUNT_ROUNDING_URL = '/api/settings/sales-discount-rounding';
// The backend's TenantSettingsService.MAX_LOGO_BYTES, for the watermark too
const MAX_PICTURE_KILOBYTES = 512;

// The pictures printouts carry: the logo at the top, the watermark faint in the middle of every page
const PICTURES = [
  {
    url: LOGO_URL, has: 'hasLogo', name: 'الشعار', alt: 'شعار الشركة', none: 'لا يوجد شعار', choose: 'اختيار شعار',
    change: 'تغيير الشعار', remove: 'حذف الشعار', tooLarge: 'LOGO_TOO_LARGE',
  },
  {
    url: WATERMARK_URL, has: 'hasWatermark', name: 'العلامة المائية', alt: 'العلامة المائية', none: 'لا توجد علامة مائية',
    choose: 'اختيار علامة مائية', change: 'تغيير العلامة المائية', remove: 'حذف العلامة المائية',
    tooLarge: 'WATERMARK_TOO_LARGE',
  },
];

// The note at the foot of every printout (the backend's V9)
const PRINT_NOTE = 'printNote';
const PRINT_NOTE_MAX_LENGTH = 1000;

// Which batches a sale's line that names none takes first (the backend's BatchOrder)
const SALES_BATCH_ORDERS = [
  { value: 'FEFO', label: 'الأقرب انتهاءً أولاً (FEFO)' },
  { value: 'LIFO', label: 'آخر وارد أولاً (LIFO)' },
];

// How the discount a sale gives is rounded down (the backend's SalesDiscountRounding)
const SALES_DISCOUNT_ROUNDINGS = [
  { value: 'ONE', label: 'الجبر للواحد' },
  { value: 'HALF', label: 'الجبر للنص' },
  { value: 'NONE', label: 'لا يوجد جبر' },
];

// The company's details printed documents show at the top, with their longest texts (the backend's V7); numbers are
// typed left to right
const COMPANY_FIELDS = [
  { name: 'companyName', label: 'اسم الشركة', maxLength: 200 },
  { name: 'companyAddress', label: 'العنوان', maxLength: 300, multiline: true },
  { name: 'companyPhones', label: 'الهواتف', maxLength: 100, dir: 'ltr' },
  { name: 'companyTaxRegistrationNo', label: 'رقم التسجيل الضريبي', maxLength: 30, dir: 'ltr' },
  { name: 'companyCommercialRegisterNo', label: 'رقم السجل التجاري', maxLength: 30, dir: 'ltr' },
];

// What a DataMatrix scanner types for GS1's group separator: a function key or one character (the backend's V8)
const SCANNER_GROUP_SEPARATOR = 'scannerGroupSeparator';

/**
 * The tenant's settings (/api/settings). A choice is saved as soon as it's made, a text when the cursor leaves it, and
 * the logo or the watermark when its file is chosen; the form then shows the settings as the backend has them. What
 * the user may not change (usePermissions) is shown, not editable. The sales drafts' idle minutes and the sales
 * discounts' rounding each have a request (and permission) of their own.
 */
export default function SettingsForm() {
  const { csrfFetch } = useContext(AuthContext);
  const permissions = usePermissions();
  const mayEdit = permissions.has(`PUT ${SETTINGS_URL}`);
  const mayChangeSalesDrafts = permissions.has(`PUT ${SALES_DRAFTS_URL}`);
  const mayChangeDiscountRounding = permissions.has(`PUT ${SALES_DISCOUNT_ROUNDING_URL}`);
  const { data: settings, error: loadError, mutate } = useSWR(SETTINGS_URL, fetchJson,
    { revalidateOnFocus: false });
  const [errorMessage, setErrorMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  // The texts typed and not saved yet, by field. Every save sends them all, so two saves close together can't undo
  // each other.
  const [edits, setEdits] = useState({});
  // The idle minutes typed and not saved yet; null when unchanged
  const [idleMinutes, setIdleMinutes] = useState(null);
  // Changed after each picture's change, so the browser shows the new one rather than the one it has
  const [pictureVersion, setPictureVersion] = useState(0);

  /** Sends a request whose answer is the settings, and shows them; false when it's refused or fails. */
  const send = async (url, options) => {
    setErrorMessage(null);
    setSaving(true);
    try {
      const response = await sendOrShowError(() => csrfFetch(url, options), setErrorMessage);
      if (!response) {
        return false;
      }
      if (!response.ok) {
        setErrorMessage(await readErrorMessage(response));
        return false;
      }
      await mutate(await response.json(), { revalidate: false });
      return true;
    } finally {
      setSaving(false);
    }
  };

  const save = async (changes) => {
    const sent = { ...edits, ...changes };
    const saved = await send(SETTINGS_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...settings, ...sent }),
    });
    if (saved) {
      // Texts typed again while it was sent stay unsaved
      setEdits((current) => Object.fromEntries(Object.entries(current)
        .filter(([name, value]) => value !== sent[name])));
    }
  };

  const saveText = (name) => {
    if (name in edits && edits[name] !== (settings[name] ?? '')) {
      save({});
    }
  };

  const saveIdleMinutes = async () => {
    if (idleMinutes === null || idleMinutes === String(settings.salesDraftIdleMinutes)) {
      setIdleMinutes(null);
      return;
    }
    const minutes = parseWholeUnits(idleMinutes);
    if (minutes === null) {
      setErrorMessage('اكتب عدد الدقائق عدداً صحيحاً، 0 أو أكبر');
      return;
    }
    if (await send(SALES_DRAFTS_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idleMinutes: Number(minutes) }),
    })) {
      setIdleMinutes(null);
    }
  };

  const saveDiscountRounding = (rounding) => send(SALES_DISCOUNT_ROUNDING_URL, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rounding }),
  });

  const uploadPicture = async (picture, file) => {
    // Checked here too: a file much larger than a picture may be cut off on its way to the backend (a connection
    // error), before the backend could say why
    if (file.size > MAX_PICTURE_KILOBYTES * 1024) {
      setErrorMessage(errorMessageFromBody({
        errorCode: picture.tooLarge, errorParams: { maxKilobytes: MAX_PICTURE_KILOBYTES },
      }));
      return;
    }
    if (await send(picture.url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file,
    })) {
      setPictureVersion((version) => version + 1);
    }
  };

  const removePicture = async (picture) => {
    if (await send(picture.url, { method: 'DELETE' })) {
      setPictureVersion((version) => version + 1);
    }
  };

  return <Container maxWidth="sm">
    {loadError && <Alert severity="error">{loadError.message}</Alert>}
    {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}
    {settings && <Stack spacing={3} sx={{ p: 1 }}>
      <FormControl disabled={saving || !mayEdit}>
        <FormLabel id="sales-batch-order">ترتيب سحب التشغيلات في المبيعات</FormLabel>
        <RadioGroup aria-labelledby="sales-batch-order" value={settings.salesBatchOrder}
          onChange={(event) => save({ salesBatchOrder: event.target.value })}>
          {SALES_BATCH_ORDERS.map(({ value, label }) =>
            <FormControlLabel key={value} value={value} control={<Radio />} label={label} />)}
        </RadioGroup>
      </FormControl>

      <FormControl disabled={saving || !mayChangeDiscountRounding}>
        <FormLabel id="sales-discount-rounding">جبر خصم المبيعات</FormLabel>
        <RadioGroup aria-labelledby="sales-discount-rounding" value={settings.salesDiscountRounding}
          onChange={(event) => saveDiscountRounding(event.target.value)}>
          {SALES_DISCOUNT_ROUNDINGS.map(({ value, label }) =>
            <FormControlLabel key={value} value={value} control={<Radio />} label={label} />)}
        </RadioGroup>
      </FormControl>

      <TextField label="دقائق انتقال مسودة المبيعات إلى التشغيلات" size="small"
        disabled={saving || !mayChangeSalesDrafts}
        value={idleMinutes ?? String(settings.salesDraftIdleMinutes ?? '')}
        onChange={(event) => setIdleMinutes(event.target.value)}
        onBlur={saveIdleMinutes}
        helperText={'مسودة فاتورة مبيعات لم تتغير هذه المدة في مرحلة الأصناف تنتقل وحدها إلى مرحلة التشغيلات،'
          + ' فلا تتغير أصنافها بعدها إلا بالرجوع إلى الأصناف؛ 0: لا تنتقل أبداً'}
        slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 5, dir: 'ltr' } }} />

      <Stack spacing={1.5} component="fieldset" sx={{ border: 0, m: 0, p: 0 }}>
        <FormLabel component="legend" sx={{ mb: 1.5 }}>ماسح DataMatrix</FormLabel>
        <TextField label="فاصل المجموعات في ماسح DataMatrix" size="small" disabled={saving || !mayEdit}
          value={edits[SCANNER_GROUP_SEPARATOR] ?? settings[SCANNER_GROUP_SEPARATOR] ?? ''}
          onChange={(event) => setEdits((current) => ({ ...current, [SCANNER_GROUP_SEPARATOR]: event.target.value }))}
          onBlur={() => saveText(SCANNER_GROUP_SEPARATOR)}
          helperText={'ما يكتبه الماسح بين حقول الكود: مفتاح من F1 إلى F12 (مثل F8) أو حرف واحد (مثل |)؛'
            + ' فارغ إذا كان الماسح يكتب فاصل GS بنفسه'}
          slotProps={{ htmlInput: { maxLength: 3, dir: 'ltr' } }} />
      </Stack>

      <Stack spacing={1.5} component="fieldset" sx={{ border: 0, m: 0, p: 0 }}>
        <FormLabel component="legend" sx={{ mb: 1.5 }}>بيانات الشركة في المطبوعات</FormLabel>
        {COMPANY_FIELDS.map(({ name, label, maxLength, multiline, dir }) =>
          <TextField key={name} label={label} size="small" multiline={multiline} minRows={multiline ? 2 : undefined}
            disabled={!mayEdit} value={edits[name] ?? settings[name] ?? ''}
            onChange={(event) => setEdits((current) => ({ ...current, [name]: event.target.value }))}
            onBlur={() => saveText(name)}
            slotProps={{ htmlInput: { maxLength, dir } }} />)}

        {PICTURES.map((picture) => <PictureSetting key={picture.url} picture={picture} has={settings[picture.has]}
          version={pictureVersion} saving={saving} mayChange={permissions.has(`PUT ${picture.url}`)}
          mayRemove={permissions.has(`DELETE ${picture.url}`)} onUpload={(file) => uploadPicture(picture, file)}
          onRemove={() => removePicture(picture)} />)}
        <FormLabel sx={{ fontSize: 13 }}>صورة PNG أو JPEG، حتى 512 كيلوبايت</FormLabel>

        <TextField label="ملاحظة أسفل المطبوعات" size="small" multiline minRows={2} disabled={!mayEdit}
          value={edits[PRINT_NOTE] ?? settings[PRINT_NOTE] ?? ''}
          onChange={(event) => setEdits((current) => ({ ...current, [PRINT_NOTE]: event.target.value }))}
          onBlur={() => saveText(PRINT_NOTE)}
          helperText="تُطبع في آخر كل مستند (الفواتير والمرتجعات والسندات...)؛ فارغة: لا شيء"
          slotProps={{ htmlInput: { maxLength: PRINT_NOTE_MAX_LENGTH } }} />
      </Stack>
    </Stack>}
  </Container>;
}

/** A picture of the printouts (the logo or the watermark): shown, chosen from a file, removed. */
function PictureSetting({ picture, has, version, saving, mayChange, mayRemove, onUpload, onRemove }) {
  const input = useRef(null);
  return <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
    <Box sx={{
      width: 160, height: 80, border: 1, borderColor: 'divider', borderRadius: 1, display: 'flex',
      alignItems: 'center', justifyContent: 'center', color: 'text.secondary', fontSize: 14, flexShrink: 0,
    }}>
      {has
        // eslint-disable-next-line @next/next/no-img-element -- the backend's image, not a static one
        ? <img src={`${picture.url}?v=${version}`} alt={picture.alt} style={{ maxWidth: '100%', maxHeight: '100%' }} />
        : picture.none}
    </Box>
    {mayChange && <Button variant="outlined" size="small" disabled={saving} onClick={() => input.current?.click()}>
      {has ? picture.change : picture.choose}
    </Button>}
    {has && mayRemove && <Button color="error" size="small" disabled={saving} onClick={onRemove}>{picture.remove}</Button>}
    <input ref={input} type="file" accept="image/png,image/jpeg" hidden aria-label={picture.name}
      onChange={(event) => {
        const file = event.target.files?.[0];
        // Cleared, so choosing the same file again is a change too
        event.target.value = '';
        if (file) {
          onUpload(file);
        }
      }} />
  </Stack>;
}
