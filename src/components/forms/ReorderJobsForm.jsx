'use client';

import {
  Alert, Box, Button, Chip, FormControl, FormControlLabel, FormLabel, Paper, Radio, RadioGroup, Stack, Table,
  TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers';
import dayjs from 'dayjs';
import useSWR from 'swr';
import { useContext, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { PICKER_SLOTS, PickerProvider } from '@/components/ui/DateTimeFields';
import { toAsciiDigits } from '@/utils/decimals';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { sendOrShowError } from '@/utils/sendOrShowError';

const API = '/api/reorder';
const RUN_AT_FORMAT = 'HH:mm';

// The jobs (the backend's ReorderJob), in the nightly run's order
const JOBS = {
  STOCK_LEVELS: {
    title: 'الحد الأدنى والأقصى',
    explanation: 'طلب كل صنف في المدة ÷ عدد أيامها × المعامل، مقرباً لأعلى؛ لكل مخزن ولكل المخازن',
  },
  BEST_DISCOUNTS: {
    title: 'أعلى خصم شراء',
    explanation: 'أعلى خصم لكل صنف في فواتير المشتريات المرحّلة في المدة، ومورده (الأحدث عند التساوي)',
  },
  LATEST_DISCOUNTS: {
    title: 'آخر خصم شراء',
    explanation: 'خصم كل صنف في آخر فاتورة مشتريات مرحّلة له، ومورده',
  },
  SCARCITY_VITALITY: {
    title: 'الندرة والحيوية',
    explanation: 'تحدد لكل صنف هل هو نادر وهل هو حيوي، إلا ما ثُبّت في ادخال الأصناف',
  },
};

const BASIS = {
  demand: [
    { value: 'SOLD', label: 'المباع ناقص المرتجع' },
    { value: 'REQUESTED', label: 'الكميات التي طلبها العملاء' },
  ],
  vitality: [
    { value: 'SOLD', label: 'تكلفة المباع ناقص المرتجع' },
    { value: 'REQUESTED', label: 'تكلفة الكميات المطلوبة (بتكلفة وحدة المبيعات)' },
  ],
  level: [
    { value: 'MIN', label: 'الحد الأدنى' },
    { value: 'MAX', label: 'الحد الأقصى' },
  ],
};

/** A date-time as the backend sends it ("2026-11-22T02:00:01.123"), to the second. */
const shownDateTime = (value) => (value ? value.replace('T', ' ').slice(0, 19) : '');

/**
 * The reorder jobs (/api/reorder): their settings, saved together, and the four jobs, each run every night at the
 * settings' time or now by a button; with each job's last run and the latest runs.
 */
export default function ReorderJobsForm() {
  const { csrfFetch } = useContext(AuthContext);
  const { data: page, error: loadError, mutate } = useSWR(API, fetchJson, { revalidateOnFocus: false });
  // The settings as edited, until saved; none while they're as the backend has them
  const [edited, setEdited] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [sending, setSending] = useState(null);

  const settings = edited ?? page?.settings;
  const edit = (changes) => setEdited({ ...settings, ...changes });

  /** Sends a request whose answer is the page; false when it's refused or fails. */
  const send = async (what, url, options) => {
    setErrorMessage(null);
    setSending(what);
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
      setSending(null);
    }
  };

  const save = async () => {
    if (await send('settings', `${API}/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(edited),
    })) {
      setEdited(null);
    }
  };

  const run = (job) => send(job ?? 'all', job ? `${API}/jobs/${job}/run` : `${API}/jobs/run-all`, { method: 'POST' });

  return <Box sx={{ height: '100%', overflow: 'auto', p: 2, boxSizing: 'border-box' }}>
    <Stack spacing={2} sx={{ maxWidth: 1000 }}>
      <Typography variant="h6">مهام الشراء وإعداداتها</Typography>
      {loadError && <Alert severity="error">{loadError.message}</Alert>}
      {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}
      {settings && <SettingsSection settings={settings} edit={edit} changed={edited != null}
        saving={sending === 'settings'} onSave={save} onCancel={() => setEdited(null)} />}
      {page && <JobsSection page={page} sending={sending} onRun={run} />}
      {page && <RunsSection runs={page.latestRuns} />}
    </Stack>
  </Box>;
}

/** A number of the settings, typed as text (Arabic digits become ASCII). */
function NumberSetting({ label, name, settings, edit, helperText, width = 150 }) {
  return <TextField size="small" label={label} value={settings[name] ?? ''} sx={{ width }} helperText={helperText}
    slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'decimal' } }}
    onChange={(event) => edit({ [name]: toAsciiDigits(event.target.value).trim() })} />;
}

function ChoiceSetting({ label, name, choices, settings, edit }) {
  return <FormControl>
    <FormLabel id={`reorder-${name}`}>{label}</FormLabel>
    <RadioGroup row aria-labelledby={`reorder-${name}`} value={settings[name]}
      onChange={(event) => edit({ [name]: event.target.value })}>
      {choices.map(({ value, label: choiceLabel }) =>
        <FormControlLabel key={value} value={value} control={<Radio size="small" />} label={choiceLabel} />)}
    </RadioGroup>
  </FormControl>;
}

function SettingsGroup({ title, children }) {
  return <Paper variant="outlined" sx={{ p: 1.5 }}>
    <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>{title}</Typography>
    <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
      {children}
    </Stack>
  </Paper>;
}

function SettingsSection({ settings, edit, changed, saving, onSave, onCancel }) {
  const props = { settings, edit };
  return <Stack spacing={1.5}>
    <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>الإعدادات</Typography>
    <SettingsGroup title="الحد الأدنى والأقصى">
      <ChoiceSetting label="الطلب" name="demandBasis" choices={BASIS.demand} {...props} />
      <NumberSetting label="عدد أيام الطلب (N)" name="demandDays" {...props} />
      <NumberSetting label="معامل الحد الأدنى (X)" name="minFactor" {...props} width={210}
        helperText="الطلب ÷ عدد الأيام × هذا المعامل" />
      <NumberSetting label="معامل الحد الأقصى (Y)" name="maxFactor" {...props} width={210}
        helperText="الطلب ÷ عدد الأيام × هذا المعامل" />
    </SettingsGroup>
    <SettingsGroup title="أعلى خصم شراء">
      <NumberSetting label="عدد الأيام (Z)" name="bestDiscountDays" {...props} />
    </SettingsGroup>
    <SettingsGroup title="الندرة">
      <NumberSetting label="عدد الأيام (S)" name="scarcityDays" {...props}
        helperText="نادر إذا لم يظهر في فاكس ولا فاتورة مشتريات مرحّلة خلالها" width={260} />
      <NumberSetting label="المعامل" name="scarcityFactor" {...props}
        helperText="ورصيده المتاح أقل من المعامل × الحد" width={230} />
      <ChoiceSetting label="الحد" name="scarcityLevel" choices={BASIS.level} {...props} />
    </SettingsGroup>
    <SettingsGroup title="الحيوية">
      <ChoiceSetting label="التكلفة" name="vitalityBasis" choices={BASIS.vitality} {...props} />
      <NumberSetting label="عدد الأيام (V)" name="vitalityDays" {...props} />
      <NumberSetting label="المئين (D)" name="vitalityPercentile" {...props}
        helperText="حيوي إذا زادت تكلفته عن هذا المئين لكل الأصناف" width={300} />
    </SettingsGroup>
    <SettingsGroup title="التشغيل الليلي">
      <PickerProvider>
        <TimePicker label="وقت التشغيل" ampm={false} format={RUN_AT_FORMAT} slots={PICKER_SLOTS}
          value={settings.runAt ? dayjs(`2000-01-01T${settings.runAt}`) : null}
          onChange={(picked) => edit({ runAt: picked?.isValid() ? picked.format(RUN_AT_FORMAT) : null })}
          slotProps={{ textField: { size: 'small', sx: { width: 150 } } }} />
      </PickerProvider>
      <Typography color="text.secondary" sx={{ alignSelf: 'center' }}>
        تعمل المهام الأربع كل ليلة في هذا الوقت؛ وإذا كان الخادم متوقفاً وقتها تعمل عند تشغيله.
      </Typography>
    </SettingsGroup>
    <Stack direction="row" spacing={1}>
      <Button variant="contained" disabled={!changed || saving} onClick={onSave}>
        {saving ? 'جارٍ الحفظ…' : 'حفظ الإعدادات'}
      </Button>
      {changed && <Button disabled={saving} onClick={onCancel}>إلغاء التعديل</Button>}
    </Stack>
  </Stack>;
}

/** Who ran a job: a user, or the nightly run. */
const runner = (run) => run.runBy ?? 'التشغيل الليلي';

function RunResult({ run }) {
  return <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
    <Chip size="small" color={run.succeeded ? 'success' : 'error'} label={run.succeeded ? 'تم' : 'فشل'} />
    <Typography variant="body2">{run.summary}</Typography>
  </Stack>;
}

function JobsSection({ page, sending, onRun }) {
  const busy = sending != null && sending !== 'settings';
  return <Stack spacing={1}>
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>المهام</Typography>
      <Button variant="contained" size="small" disabled={busy} onClick={() => onRun(null)}>
        {sending === 'all' ? 'جارٍ تشغيل كل المهام…' : 'تشغيل كل المهام الآن'}
      </Button>
    </Stack>
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>المهمة</TableCell>
          <TableCell>آخر تشغيل</TableCell>
          <TableCell>النتيجة</TableCell>
          <TableCell />
        </TableRow>
      </TableHead>
      <TableBody>
        {page.lastRuns.map(({ job, lastRun }) => <TableRow key={job}>
          <TableCell>
            <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{JOBS[job].title}</Typography>
            <Typography variant="caption" color="text.secondary">{JOBS[job].explanation}</Typography>
          </TableCell>
          <TableCell sx={{ whiteSpace: 'nowrap' }}>
            {lastRun ? <><bdi dir="ltr">{shownDateTime(lastRun.startedAt)}</bdi><br />{runner(lastRun)}</>
              : 'لم تعمل بعد'}
          </TableCell>
          <TableCell>{lastRun && <RunResult run={lastRun} />}</TableCell>
          <TableCell>
            <Button size="small" variant="outlined" disabled={busy} onClick={() => onRun(job)}>
              {sending === job ? 'جارٍ التشغيل…' : 'تشغيل الآن'}
            </Button>
          </TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </Stack>;
}

function RunsSection({ runs }) {
  return <Stack spacing={1}>
    <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>آخر التشغيلات</Typography>
    {runs.length === 0
      ? <Typography color="text.secondary">لم تعمل أي مهمة بعد.</Typography>
      : <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>بدأت</TableCell>
            <TableCell>انتهت</TableCell>
            <TableCell>المهمة</TableCell>
            <TableCell>شغّلها</TableCell>
            <TableCell>النتيجة</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {runs.map((run) => <TableRow key={run.id}>
            <TableCell sx={{ whiteSpace: 'nowrap' }}><bdi dir="ltr">{shownDateTime(run.startedAt)}</bdi></TableCell>
            <TableCell sx={{ whiteSpace: 'nowrap' }}><bdi dir="ltr">{shownDateTime(run.finishedAt)}</bdi></TableCell>
            <TableCell>{JOBS[run.job].title}</TableCell>
            <TableCell>{runner(run)}</TableCell>
            <TableCell><RunResult run={run} /></TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
  </Stack>;
}
