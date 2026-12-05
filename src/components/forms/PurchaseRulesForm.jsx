'use client';

import {
  Alert, Box, Button, Checkbox, FormControl, FormControlLabel, FormLabel, Paper, Radio, RadioGroup, Stack, Table,
  TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import useSWR from 'swr';
import { useContext, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { toAsciiDigits } from '@/utils/decimals';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { RULE_COLORS } from '@/utils/purchaseDecisions';
import { sendOrShowError } from '@/utils/sendOrShowError';
import { usePermissions } from '@/utils/usePermissions';

const API = '/api/purchase-rules';
const LEVELS = { MIN: 'الحد الأدنى', MAX: 'الحد الأقصى' };
const EMPTY_RULE = {
  id: null, scarce: false, vital: false, neverBought: false, differenceFrom: '', differenceTo: '', level: 'MIN',
  factor: '1', color: null,
};

/** A number shown left to right, so a minus sign stays in front. */
const LtrNumber = ({ value }) => <bdi dir="ltr">{value}</bdi>;

/** A rule's (or a gap's) range in words: from (included) up to (not included), an empty end open. */
function RangeText({ rule }) {
  if (rule.neverBought) {
    return 'لم يُشترَ من قبل';
  }
  const { differenceFrom: from, differenceTo: to } = rule;
  if (from == null && to == null) {
    return 'أي فرق';
  }
  if (from == null) {
    return <>أقل من <LtrNumber value={to} /></>;
  }
  if (to == null) {
    return <>من <LtrNumber value={from} /> فأكثر</>;
  }
  return <>من <LtrNumber value={from} /> إلى أقل من <LtrNumber value={to} /></>;
}

const yesNo = (value) => (value ? 'نعم' : 'لا');

/** A colour's square, as the purchase invoice's discount difference shows it; a dash for none. */
function Swatch({ color, size = 20 }) {
  if (!color) {
    return '—';
  }
  const name = RULE_COLORS.find((known) => known.value === color)?.name ?? color;
  return <Box title={name} aria-label={name} sx={{
    width: size, height: size, borderRadius: 0.5, bgcolor: color, border: 1, borderColor: 'divider',
  }} />;
}

/**
 * The purchase rules (/api/purchase-rules): for each scarcity and vitality, how much to buy given the difference between
 * the best fax discount and the product's purchase discount. A rule is added or changed in the box above the list. A
 * rule's colour (optional) colours a purchase invoice line's discount difference when the rule fits it.
 */
export default function PurchaseRulesForm() {
  const { csrfFetch } = useContext(AuthContext);
  const confirm = useConfirm();
  const permissions = usePermissions();
  const mayAdd = permissions.has(`POST ${API}`);
  const mayChange = permissions.has(`PUT ${API}/{id}`);
  const mayDelete = permissions.has(`DELETE ${API}/{id}`);
  // The rules, and what they don't cover yet (the backend's PurchaseRulesView)
  const { data, error: loadError, mutate } = useSWR(API, fetchJson, { revalidateOnFocus: false });
  const rules = data?.rules;
  // The rule being added or changed; none while the box is closed
  const [editing, setEditing] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [sending, setSending] = useState(false);

  /** Sends a request whose answer is the rules; false when it's refused or fails. */
  const send = async (url, options) => {
    setErrorMessage(null);
    setSending(true);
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
      setSending(false);
    }
  };

  const save = async () => {
    const body = {
      ...editing,
      differenceFrom: editing.differenceFrom === '' ? null : editing.differenceFrom,
      differenceTo: editing.differenceTo === '' ? null : editing.differenceTo,
    };
    const saved = await send(editing.id == null ? API : `${API}/${editing.id}`, {
      method: editing.id == null ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (saved) {
      setEditing(null);
    }
  };

  const remove = async (rule) => {
    if (await confirm({ title: `حذف القاعدة رقم ${rule.id}؟`, confirmLabel: 'حذف', color: 'error' })) {
      await send(`${API}/${rule.id}`, { method: 'DELETE' });
    }
  };

  const edit = (rule) => {
    setErrorMessage(null);
    setEditing({ ...rule, differenceFrom: rule.differenceFrom ?? '', differenceTo: rule.differenceTo ?? '' });
  };

  return <Box sx={{ height: '100%', overflow: 'auto', p: 2, boxSizing: 'border-box' }}>
    <Stack spacing={2} sx={{ maxWidth: 1000 }}>
      <Typography variant="h6">قواعد الشراء</Typography>
      <Alert severity="info">
        لكل صنف في الفاكسات المختارة: الفرق = أعلى خصم له في الفاكسات − خصم شرائه (أعلى خصم في مدة مهمة أعلى خصم شراء، وإلا
        آخر خصم). تنطبق القاعدة التي لها نفس ندرة الصنف وحيويته ويقع الفرق في مداها؛ والصنف الذي لم يُشترَ من قبل تنطبق
        عليه قاعدة «لم يُشترَ من قبل». الكمية المستهدفة = المعامل × الحد الأدنى أو الأقصى (مقربة لأعلى)، ويُشترى منها ما
        ينقص عن الرصيد المتاح. إذا لم تنطبق قاعدة فلا يُشترى شيء.
      </Alert>
      {loadError && <Alert severity="error">{loadError.message}</Alert>}
      {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}

      {editing
        ? <RuleEditor rule={editing} onChange={setEditing} sending={sending} onSave={save}
          onCancel={() => {
            setEditing(null);
            setErrorMessage(null);
          }} />
        : mayAdd && <Box><Button variant="contained" onClick={() => edit(EMPTY_RULE)}>إضافة قاعدة</Button></Box>}

      {data && <Coverage gaps={data.gaps}
        onAdd={mayAdd ? (gap) => edit({ ...EMPTY_RULE, ...gap, id: null }) : undefined} />}

      {rules && (rules.length === 0
        ? <Typography color="text.secondary">لا توجد قواعد بعد: لن يُقترح شراء أي صنف.</Typography>
        : <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>رقم</TableCell>
              <TableCell>نادر</TableCell>
              <TableCell>حيوي</TableCell>
              <TableCell>الفرق (نقاط مئوية)</TableCell>
              <TableCell>الكمية المستهدفة</TableCell>
              <TableCell>اللون</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {rules.map((rule) => <TableRow key={rule.id} selected={editing?.id === rule.id}>
              <TableCell>{rule.id}</TableCell>
              <TableCell>{yesNo(rule.scarce)}</TableCell>
              <TableCell>{yesNo(rule.vital)}</TableCell>
              <TableCell><RangeText rule={rule} /></TableCell>
              <TableCell><LtrNumber value={rule.factor} /> × {LEVELS[rule.level]}</TableCell>
              <TableCell><Swatch color={rule.color} /></TableCell>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {mayChange && <Button size="small" disabled={sending} onClick={() => edit(rule)}>تعديل</Button>}
                {mayDelete && <Button size="small" color="error" disabled={sending}
                  onClick={() => remove(rule)}>حذف</Button>}
              </TableCell>
            </TableRow>)}
          </TableBody>
        </Table>)}
    </Stack>
  </Box>;
}

/** A scarcity and vitality in words. */
const caseName = ({ scarce, vital }) => `${scarce ? 'نادر' : 'غير نادر'} و${vital ? 'حيوي' : 'غير حيوي'}`;

/**
 * Whether the rules cover every case: for each scarcity and vitality, a never-bought rule and ranges covering every
 * difference from −100 to 100. Each case missing is a button that starts a rule for it. The suggestion is refused until
 * none is missing.
 */
function Coverage({ gaps, onAdd }) {
  if (gaps.length === 0) {
    return <Alert severity="success">القواعد تغطي كل الحالات، ولا تتداخل: لكل صنف قاعدة واحدة بالضبط.</Alert>;
  }
  const cases = [];
  for (const gap of gaps) {
    const name = caseName(gap);
    const known = cases.find((entry) => entry.name === name);
    if (known) {
      known.gaps.push(gap);
    } else {
      cases.push({ name, gaps: [gap] });
    }
  }
  return <Alert severity="warning">
    <Typography variant="body2" sx={{ mb: 1 }}>
      حالات بلا قاعدة ({gaps.length}): لا يُحسب اقتراح الشراء حتى تُغطى كلها.{onAdd && ' اضغط على حالة لإضافة قاعدة لها.'}
    </Typography>
    {cases.map(({ name, gaps: caseGaps }) => <Stack key={name} direction="row" spacing={1} useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.5 }}>
      <Typography variant="body2" sx={{ fontWeight: 'bold', minWidth: 140 }}>{name}:</Typography>
      {caseGaps.map((gap) => <Button key={`${gap.neverBought}/${gap.differenceFrom}/${gap.differenceTo}`}
        size="small" variant="outlined" color="warning" disabled={!onAdd} onClick={() => onAdd(gap)}>
        <RangeText rule={gap} />
      </Button>)}
    </Stack>)}
  </Alert>;
}

function RuleEditor({ rule, onChange, sending, onSave, onCancel }) {
  const change = (changes) => onChange({ ...rule, ...changes });
  const numberField = (name, label, helperText) => <TextField size="small" label={label} value={rule[name]}
    disabled={rule.neverBought} helperText={helperText} sx={{ width: 190 }}
    slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'decimal' } }}
    onChange={(event) => change({ [name]: toAsciiDigits(event.target.value).trim() })} />;

  return <Paper variant="outlined" sx={{ p: 2 }}>
    <Stack spacing={2}>
      <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
        {rule.id == null ? 'قاعدة جديدة' : `تعديل القاعدة رقم ${rule.id}`}
      </Typography>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <FormControlLabel label="نادر" control={<Checkbox checked={rule.scarce}
          onChange={(event) => change({ scarce: event.target.checked })} />} />
        <FormControlLabel label="حيوي" control={<Checkbox checked={rule.vital}
          onChange={(event) => change({ vital: event.target.checked })} />} />
        <FormControlLabel label="لم يُشترَ من قبل (بلا فرق)" control={<Checkbox checked={rule.neverBought}
          onChange={(event) => change({ neverBought: event.target.checked })} />} />
      </Stack>
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
        {numberField('differenceFrom', 'الفرق من (شاملاً)', 'فارغ: بلا حد أدنى')}
        {numberField('differenceTo', 'إلى أقل من', 'فارغ: بلا حد أعلى')}
        <TextField size="small" label="المعامل" value={rule.factor} sx={{ width: 120 }}
          helperText="0: لا يُشترى"
          slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'decimal' } }}
          onChange={(event) => change({ factor: toAsciiDigits(event.target.value).trim() })} />
        <FormControl>
          <FormLabel id="rule-level">× الحد</FormLabel>
          <RadioGroup row aria-labelledby="rule-level" value={rule.level}
            onChange={(event) => change({ level: event.target.value })}>
            {Object.entries(LEVELS).map(([value, label]) =>
              <FormControlLabel key={value} value={value} control={<Radio size="small" />} label={label} />)}
          </RadioGroup>
        </FormControl>
      </Stack>
      <ColorPicker value={rule.color} onChange={(color) => change({ color })} />
      <Stack direction="row" spacing={1}>
        <Button variant="contained" disabled={sending} onClick={onSave}>حفظ</Button>
        <Button disabled={sending} onClick={onCancel}>إلغاء</Button>
      </Stack>
    </Stack>
  </Paper>;
}

/**
 * The rule's colour: one of RULE_COLORS, or none. In a purchase invoice made by the suggestion, a line's discount
 * difference takes the colour of the rule it fits.
 */
function ColorPicker({ value, onChange }) {
  const choice = (color, label, content) => <Box component="button" type="button" key={color ?? 'none'}
    aria-label={label} aria-pressed={value === color} title={label} onClick={() => onChange(color)}
    sx={{
      p: 0.25, border: 2, borderRadius: 1, cursor: 'pointer', bgcolor: 'transparent', display: 'flex',
      borderColor: value === color ? 'primary.main' : 'transparent',
    }}>
    {content}
  </Box>;
  return <Stack spacing={0.5}>
    <Typography variant="body2" color="text.secondary">
      اللون: يلوّن فرق الخصم في فواتير المشتريات المنشأة من الاقتراح حين تنطبق القاعدة عليه
    </Typography>
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
      {choice(null, 'بلا لون', <Typography variant="body2" sx={{ px: 0.5 }}>بلا لون</Typography>)}
      {RULE_COLORS.map(({ value: color, name }) => choice(color, name, <Swatch color={color} size={24} />))}
    </Stack>
  </Stack>;
}
