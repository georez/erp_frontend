'use client';

import {
  Alert, Box, Button, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import { Big } from 'bigdecimal.js';
import useSWR, { useSWRConfig } from 'swr';
import { useContext, useRef, useState } from 'react';
import { AuthContext } from '@/components/AuthProvider';
import { useConfirm } from '@/components/ui/ConfirmDialog';
import { formatExactAmount } from '@/utils/decimals';
import { errorMessageFromBody } from '@/utils/errorMessages';
import { fetchJson, readErrorMessage } from '@/utils/fetchJson';
import { linkTarget } from '@/utils/reportutils';
import { sendOrShowError } from '@/utils/sendOrShowError';
import { usePermissions } from '@/utils/usePermissions';
import { DocumentWindow } from './document/DocumentLayout';
import { LinesGrid, textColumn } from './document/LinesGrid';
import { NUMBER_CELL } from './document/amounts';

const API = '/api/migration';
// The backend's MigrationService.MAX_FILE_BYTES; next.config's proxyClientMaxBodySize takes a little more
const MAX_FILE_MEGABYTES = 50;

const ACCOUNT_API = `${API}/opening-balances-account`;
// The files after which أرصدة افتتاحية's balance is shown, and settled
const OPENING_FILES = ['opening-stock', 'balances'];
// A created document's link, as a report's opens it: its page by the document's name, its id
const DOCUMENT_LINK = { documentColumn: 'document', idColumn: 'id' };

const ROW_COLUMN = { ...textColumn('row', 'الصف', { flex: 0, minWidth: 70 }), width: 70, cellStyle: NUMBER_CELL };
const MESSAGE_COLUMN = textColumn('message', 'المشكلة', { flex: 4, minWidth: 300 });
// A file of several sheets says which one a row is on
const SHEET_COLUMN = textColumn('sheetTitle', 'الورقة', { flex: 1, minWidth: 140 });
// The Excel files the file pickers offer
const EXCEL_TYPES = {
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
  'application/vnd.ms-excel': ['.xls'],
};
// A file changed on disk since it was chosen, which the browser won't send again
const FILE_CHANGED = 'تغيّر الملف على الجهاز بعد اختياره (عُدِّل وحُفظ)، فلا يستطيع المتصفح قراءته: اختره من جديد ثم افحصه.';

/**
 * Migrating from another system (ترحيل البيانات, /api/migration): its Excel files, imported one at a time in their
 * order, as each names records the ones before it add (a product its category, the opening stock its warehouses and
 * products). For the file chosen: its sheets' columns, its template to download, and a filled-in file chosen, checked
 * (every refused row listed, nothing added) and then imported, all its rows or none. The opening stock is imported as
 * a draft opening balance for each warehouse and the balances as a draft opening entry, linked here, to review and post
 * on their own pages; then أرصدة افتتاحية, where the two meet, shows what's left in it, and settles it.
 */
export default function MigrationForm() {
  const { data: sheets, error: loadError } = useSWR(`${API}/sheets`, fetchJson, { revalidateOnFocus: false });
  const [sheetPath, setSheetPath] = useState(null);

  const sheet = sheets?.find((candidate) => candidate.path === sheetPath) ?? sheets?.[0];
  return <DocumentWindow>
    <Box sx={{ overflow: 'auto', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography variant="h6">ترحيل البيانات من نظام آخر</Typography>
      <Alert severity="info">
        استورد الملفات بالترتيب: كل ملف يذكر ما أضافته الملفات قبله (الصنف يذكر تصنيفه، والعميل تصنيفه وشريحته، وكود
        المورد مورده وصنفه، والرصيد الافتتاحي مخازنه وأصنافه، والأرصدة حساباتها وعملاءها ومورديها). الملفات التي لا
        تحتاجها (الحسابات الإضافية، أكواد الموردين…) اتركها. لكل ملف: حمّل نموذجه، واملأه تحت صف العناوين دون تغيير العناوين أو ترتيبها،
        ثم اختر الملف وافحصه؛ يُعرض كل صف مرفوض وسببه. الاستيراد يضيف كل صفوف الملف، أو لا شيء إذا رُفض أي صف.
      </Alert>
      {loadError && <Alert severity="error">{loadError.message}</Alert>}
      {sheets && <>
        <ToggleButtonGroup size="small" exclusive value={sheet.path} sx={{ flexWrap: 'wrap' }}
          onChange={(event, value) => value && setSheetPath(value)}>
          {sheets.map((option, index) => <ToggleButton key={option.path} value={option.path}>
            {index + 1}. {option.title}
          </ToggleButton>)}
        </ToggleButtonGroup>
        {/* A sheet of its own: another sheet starts with no file chosen and nothing checked */}
        <SheetImport key={sheet.path} sheet={sheet} />
      </>}
    </Box>
  </DocumentWindow>;
}

/** Sends a request and answers with its JSON body; null (the error shown) when it's refused or fails. */
async function sendForJson(send, setErrorMessage) {
  const response = await sendOrShowError(send, setErrorMessage);
  if (!response) {
    return null;
  }
  if (!response.ok) {
    setErrorMessage(await readErrorMessage(response));
    return null;
  }
  return response.json();
}

/**
 * One sheet: its columns, its template, and checking and importing a filled-in file.
 *
 * The file chosen is read again each time it's sent, so it can be fixed in Excel, saved, and checked again without
 * choosing it again: where the browser has file handles (Edge, Chrome), through one, which reads the file as it's saved
 * now; elsewhere a file input's file, which the browser can't read once the file has changed, so the user is asked to
 * choose it again (FILE_CHANGED) rather than told the connection failed.
 */
function SheetImport({ sheet }) {
  const { csrfFetch } = useContext(AuthContext);
  const permissions = usePermissions();
  const { mutate } = useSWRConfig();
  const confirm = useConfirm();
  // The file chosen: its name, and its handle (handle) or the file input's file (file)
  const [chosen, setChosen] = useState(null);
  // What the last check or import answered, for the file chosen then
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  // The request being sent: 'check' or 'import'; none while there's none
  const [sending, setSending] = useState(null);
  const fileInput = useRef(null);

  const downloadTemplate = async () => {
    setErrorMessage(null);
    const response = await sendOrShowError(() => fetch(`${API}/${sheet.path}/template`, { credentials: 'include' }),
      setErrorMessage);
    if (!response) {
      return;
    }
    if (!response.ok) {
      setErrorMessage(await readErrorMessage(response));
      return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = `${sheet.title}.xlsx`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  /** The chosen file's content as it is now; null (the message shown) when it can't be read. */
  const readChosen = async () => {
    try {
      const current = chosen.handle ? await chosen.handle.getFile() : chosen.file;
      // Read now: a file changed since a file input chose it fails here, not as a failed request
      return new Blob([await current.arrayBuffer()]);
    } catch (error) {
      console.error('Reading the chosen file failed:', error);
      setErrorMessage(FILE_CHANGED);
      return null;
    }
  };

  /** Sends the file to check or import it; the result is shown, or the file's refusal. */
  const send = async (action) => {
    setErrorMessage(null);
    const file = await readChosen();
    if (!file) {
      return;
    }
    if (file.size > MAX_FILE_MEGABYTES * 1024 * 1024) {
      // Checked here too: a much larger file may be cut off on its way to the backend, before it could say why
      setErrorMessage(errorMessageFromBody({
        errorCode: 'MIGRATION_FILE_TOO_LARGE', errorParams: { maxMegabytes: MAX_FILE_MEGABYTES },
      }));
      return;
    }
    setSending(action);
    try {
      const answered = await sendForJson(() => csrfFetch(`${API}/${sheet.path}/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
      }), setErrorMessage);
      setResult(answered && { ...answered, action, chosen });
      if (answered?.created.length > 0) {
        // Drafts made: what's still to post before أرصدة افتتاحية is final
        await mutate(ACCOUNT_API);
      }
    } finally {
      setSending(null);
    }
  };

  const importFile = async () => {
    if (!await confirm({
      title: `استيراد ${result.rowCount} صفاً إلى ${sheet.title}؟`,
      message: 'تُضاف كل صفوف الملف. لا يُلغى الاستيراد بعد ذلك إلا بحذف السجلات واحداً واحداً من شاشات إدخالها.',
      confirmLabel: 'استيراد',
    })) {
      return;
    }
    await send('import');
  };

  const choose = (file) => {
    setChosen(file);
    setResult(null);
    setErrorMessage(null);
  };

  /** Chooses the file: through a file handle where the browser has them, else the file input. */
  const chooseFile = async () => {
    if (!window.showOpenFilePicker) {
      fileInput.current?.click();
      return;
    }
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'Excel', accept: EXCEL_TYPES }],
      });
      choose({ name: handle.name, handle });
    } catch (error) {
      // Cancelled: the file chosen before stays
      if (error.name !== 'AbortError') {
        console.error('Choosing the file failed:', error);
        fileInput.current?.click();
      }
    }
  };

  const checked = result != null && result.chosen === chosen;
  const imported = checked && result.action === 'import' && result.importedCount > 0;
  // An issue of the file as a whole (its totals) has neither a sheet nor a row
  const issues = checked ? result.issues.map((issue, index) => ({
    id: index, sheetTitle: issue.sheetTitle ?? 'الملف', row: issue.row ?? '',
    message: errorMessageFromBody(issue, issue.errorMessage),
  })) : [];
  const severalSheets = sheet.parts.length > 1;

  return <Stack spacing={1.5} sx={{ flex: 1, minHeight: 0 }}>
    {sheet.parts.map((part, index) => <ColumnsTable key={part.title} part={part}
      title={severalSheets ? `الورقة ${index + 1} في الملف: ${part.title}${part.optional ? ' (اختيارية)' : ''}` : null} />)}

    {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}

    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
      <Button variant="outlined" disabled={sending != null} onClick={downloadTemplate}>تحميل نموذج Excel</Button>
      <Button variant="outlined" disabled={sending != null} onClick={chooseFile}>
        اختيار الملف
      </Button>
      <Typography color={chosen ? 'text.primary' : 'text.secondary'} noWrap sx={{ maxWidth: 280 }}>
        {chosen ? <bdi>{chosen.name}</bdi> : 'لم يُختر ملف'}
      </Typography>
      <input ref={fileInput} type="file" hidden
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            choose({ name: file.name, file });
          }
          // The same file chosen again (after fixing it) is a change too
          event.target.value = '';
        }} />
      {permissions.has(`POST ${API}/{sheet}/check`) && <Button variant="contained" color="inherit"
        disabled={sending != null || chosen == null || imported} onClick={() => send('check')}>
        {sending === 'check' ? 'جارٍ الفحص…' : 'فحص الملف'}
      </Button>}
      {permissions.has(`POST ${API}/{sheet}/import`) && <Button variant="contained"
        disabled={sending != null || !checked || result.issueCount > 0 || imported} onClick={importFile}>
        {sending === 'import' ? 'جارٍ الاستيراد…' : 'استيراد'}
      </Button>}
    </Stack>

    {checked && <ResultAlert result={result} title={sheet.title} />}
    {imported && result.created.length > 0 && <CreatedDrafts created={result.created} />}
    {issues.length > 0 && <LinesGrid rows={issues} readOnly emptyText="" minHeight={200}
      columnDefs={severalSheets ? [SHEET_COLUMN, ROW_COLUMN, MESSAGE_COLUMN] : [ROW_COLUMN, MESSAGE_COLUMN]} />}
    {OPENING_FILES.includes(sheet.path) && <OpeningBalancesPanel />}
  </Stack>;
}

/** A document's link, opened in a tab of its own: its page's title and number, or the text given. */
function DocumentLink({ document, id, children }) {
  const target = linkTarget(DOCUMENT_LINK, { document, id });
  return <a href={target.url} target="_blank" rel="noopener noreferrer">{children ?? `${target.title} رقم ${id}`}</a>;
}

/**
 * The drafts an import made (the opening stock's opening balances, the balances' opening entry), each opened in a tab
 * of its own to review and post.
 */
function CreatedDrafts({ created }) {
  const entryMade = created.some((document) => document.document === 'journal-entry');
  return <Alert severity="info">
    أُنشئت هذه المسودات؛ راجع كل واحدة وارحّلها من صفحتها، يوم بدء العمل وقبل أول بيع
    {entryMade && ' (واجعل تاريخ القيد الافتتاحي أول لحظة في ذلك اليوم)'}:
    <Box component="ul" sx={{ m: 0, mt: 0.5, pr: 2.5 }}>
      {created.map((document) => <li key={document.id}>
        <DocumentLink document={document.document} id={document.id} />
        {' '}— {document.name} ({document.lineCount} سطراً)
      </li>)}
    </Box>
  </Alert>;
}

/**
 * أرصدة افتتاحية, where the opening stock and the opening entry meet: its balance from what's posted, what's still to
 * post, and settling what's left to an account chosen in a draft entry (or by an entry of the user's own). Settling is
 * offered only once both are posted: before, the balance isn't the difference between the stock and the books.
 */
function OpeningBalancesPanel() {
  const { csrfFetch } = useContext(AuthContext);
  const permissions = usePermissions();
  const { data: account, error: loadError, mutate } = useSWR(ACCOUNT_API, fetchJson, { revalidateOnFocus: false });
  const [settleTo, setSettleTo] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [sending, setSending] = useState(false);

  if (loadError) {
    return <Alert severity="error">{loadError.message}</Alert>;
  }
  if (!account) {
    return null;
  }
  const balance = Big(account.balance);
  const postedEntry = account.openingEntries.some((entry) => entry.status === 'POSTED');
  const pending = account.draftOpeningBalanceIds.length > 0 || !postedEntry;
  // A settling entry made and not posted: the balance stays until it is
  const settling = account.draftSettlingEntryIds.length > 0;

  const settle = async () => {
    setErrorMessage(null);
    setSending(true);
    try {
      const settled = await sendForJson(() => csrfFetch(`${ACCOUNT_API}/settle`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: settleTo }),
      }), setErrorMessage);
      if (settled) {
        await mutate();
      }
    } finally {
      setSending(false);
    }
  };

  return <Stack spacing={1} sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: 1, flexShrink: 0 }}>
    <Stack direction="row" spacing={2} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
      <Typography sx={{ fontWeight: 'bold' }}>حساب {account.accountName}</Typography>
      <Typography>
        الرصيد من المرحّل:{' '}
        <b><bdi dir="ltr">{formatExactAmount(balance.abs().toPlainString())}</bdi></b>
        {balance.signum() > 0 && ' مدين'}{balance.signum() < 0 && ' دائن'}
      </Typography>
      <Button size="small" disabled={sending} onClick={() => mutate()}>تحديث</Button>
    </Stack>
    <Typography variant="body2" color="text.secondary">
      الرصيد الافتتاحي للمخزون يجعله دائناً بقيمة المخزون المستلم، والقيد الافتتاحي يجعله مديناً بقيمة المخزون في
      الدفاتر القديمة؛ بعد ترحيلهما يكون صفراً، أو يبقى فيه الفرق بين الجرد والدفاتر.
    </Typography>
    {account.draftOpeningBalanceIds.length > 0 && <Alert severity="warning">
      أرصدة افتتاحية للمخزون لم تُرحّل بعد، ويتغير الرصيد بترحيلها:{' '}
      {account.draftOpeningBalanceIds.map((id, index) => <span key={id}>
        {index > 0 && '، '}<DocumentLink document="opening-balance" id={id}>رقم {id}</DocumentLink>
      </span>)}
    </Alert>}
    {account.openingEntries.length === 0 && <Alert severity="warning">لم يُستورد القيد الافتتاحي بعد.</Alert>}
    {account.openingEntries.filter((entry) => entry.status !== 'POSTED').map((entry) => <Alert key={entry.id}
      severity="warning">
      القيد الافتتاحي <DocumentLink document="journal-entry" id={entry.id}>رقم {entry.id}</DocumentLink> لم يُرحّل بعد.
    </Alert>)}
    {balance.signum() === 0 && !pending && <Alert severity="success">
      الرصيد صفر: الأرصدة الافتتاحية للمخزون والقيد الافتتاحي مرحّلة، ولم يبق فرق بين المخزون والدفاتر.
    </Alert>}
    {errorMessage && <Alert severity="error" onClose={() => setErrorMessage(null)}>{errorMessage}</Alert>}
    {account.draftSettlingEntryIds.map((id) => <Alert key={id} severity="info">
      قيد التسوية <DocumentLink document="journal-entry" id={id}>رقم {id}</DocumentLink> مسودة: راجعه وارحّله، فيصير
      الرصيد صفراً.
    </Alert>)}
    {balance.signum() !== 0 && pending && <Typography variant="body2" color="text.secondary">
      تُسوّى الأرصدة بعد ترحيل الأرصدة الافتتاحية للمخزون والقيد الافتتاحي: قبلها لا يكون الرصيد هو الفرق.
    </Typography>}
    {balance.signum() !== 0 && !pending && !settling && permissions.has(`POST ${ACCOUNT_API}/settle`) && <Stack
      direction="row" spacing={1}
      sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography>سوِّ الرصيد على:</Typography>
      <ToggleButtonGroup size="small" exclusive value={settleTo} onChange={(event, value) => setSettleTo(value)}>
        {account.settleTo.map((choice) => <ToggleButton key={choice.id} value={choice.id}>
          {choice.name}
        </ToggleButton>)}
      </ToggleButtonGroup>
      <Button variant="contained" size="small" disabled={sending || settleTo == null} onClick={settle}>
        إنشاء قيد التسوية (مسودة)
      </Button>
      <Typography variant="body2" color="text.secondary">أو سوِّه بقيد يومية من عندك.</Typography>
    </Stack>}
  </Stack>;
}

/** What the last check or import of the chosen file found. */
function ResultAlert({ result, title }) {
  if (result.importedCount > 0) {
    return <Alert severity="success">استُورد {result.importedCount} صفاً إلى {title}.</Alert>;
  }
  if (result.issueCount === 0) {
    return <Alert severity="success">الملف سليم: {result.rowCount} صفاً جاهزاً للاستيراد.</Alert>;
  }
  return <Alert severity="error">
    {result.issueCount} مشكلة في {result.rowCount} صفاً؛ لا يُستورد شيء حتى تُصلح كلها في الملف: أصلحها واحفظه ثم
    افحصه من جديد.
    {result.issueCount > result.issues.length && ` تُعرض أول ${result.issues.length} منها.`}
  </Alert>;
}

/**
 * A sheet's columns, in the template's order: each one's header, whether it's required, and what it takes; under the
 * sheet's title when the file has several.
 */
function ColumnsTable({ part, title }) {
  return <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflowX: 'auto', flexShrink: 0 }}>
    {title && <Typography sx={{ px: 2, pt: 1, fontWeight: 'bold' }}>{title}</Typography>}
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell sx={{ width: 60 }}>العمود</TableCell>
          <TableCell sx={{ width: 200 }}>العنوان في الصف الأول</TableCell>
          <TableCell sx={{ width: 90 }} />
          <TableCell>ما يُكتب فيه</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {part.columns.map((column, index) => <TableRow key={column.key}>
          <TableCell><bdi>{String.fromCharCode(65 + index)}</bdi></TableCell>
          <TableCell><b>{column.header}</b></TableCell>
          <TableCell>
            <Chip size="small" label={column.required ? 'مطلوب' : 'اختياري'}
              color={column.required ? 'primary' : 'default'} variant={column.required ? 'filled' : 'outlined'} />
          </TableCell>
          <TableCell>{column.note}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </Box>;
}
