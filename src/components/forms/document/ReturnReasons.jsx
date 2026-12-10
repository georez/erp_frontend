'use client';

import AssignmentReturnIcon from '@mui/icons-material/AssignmentReturn';
import {
  Button, Chip, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, TextField,
} from '@mui/material';
import { useState } from 'react';
import VirtualAutocomplete from '@/components/ui/VirtualAutocomplete';
import { usePermissions } from '@/utils/usePermissions';
import { Permitted } from './DocumentActions';

/*
 * Why goods come back, on the sales and purchase returns: each line (a batch) gives one reason or more, from the
 * shared list (أسباب الإرجاع); posting needs them on every line. "إرجاع الفاتورة كاملة" fills a return against an invoice
 * with everything left of it, each line with the reasons chosen.
 */

/** The return lines' reasons, by id, as the entry row keeps them (an array of ids). */
export const NO_REASONS = [];

/** The ids of a line's reasons ({ id, name }), for the entry row to edit it. */
export const reasonIdsOf = (line) => (line.reasons ?? []).map((reason) => reason.id);

/** The entry row's reasons checked at OK: an error when there are none. */
export const missingReasons = (reasonIds) => (reasonIds.length === 0 ? 'اختر سبب الإرجاع' : null);

/** The grid's column of each line's reasons. */
export const reasonsColumn = () => ({
  field: 'reasons', headerName: 'أسباب الإرجاع', flex: 2, minWidth: 160,
  valueFormatter: ({ value }) => (value ?? []).map((reason) => reason.name).join('، '),
  tooltipValueGetter: ({ value }) => (value ?? []).map((reason) => reason.name).join('، '),
});

/**
 * Reasons chosen from the list (useOptions('return_reasons')), one or more, as chips; the list stays open while they're
 * picked. Enter on a closed list moves on to the next field (moveOnEnter).
 *
 * @param value the ids chosen
 */
export function ReasonsPicker({ options, value, onChange, inputRef, error, minWidth = 220, autoFocus }) {
  const chosen = value.map((id) => options.find((option) => option.value === id) ?? { value: id, label: `#${id}` });
  return <VirtualAutocomplete multiple size="small" sx={{ flex: 2, minWidth }} options={options} value={chosen}
    onChange={(event, next) => onChange(next.map((option) => option.value))}
    isOptionEqualToValue={(option, other) => option.value === other.value}
    getOptionLabel={(option) => option.label ?? ''}
    disableCloseOnSelect autoHighlight openOnFocus limitTags={2} noOptionsText="لا توجد أسباب بهذا النص"
    renderValue={(values, getItemProps) => values.map((option, index) => {
      const { key, ...itemProps } = getItemProps({ index });
      return <Chip key={key} size="small" label={option.label} {...itemProps} />;
    })}
    renderInput={(params) => <TextField {...params} label="أسباب الإرجاع" inputRef={inputRef} autoFocus={autoFocus}
      placeholder={value.length === 0 ? 'اختر سبباً أو أكثر…' : undefined} error={!!error} helperText={error} />} />;
}

/**
 * The button that fills the return with what's left of its invoice, after the reasons are chosen in a dialog. For a
 * new return, its draft is created first (useDocument's sendCreatingDraft).
 *
 * @param api      the return's backend path ("/api/sales-returns")
 * @param isNew    the return isn't saved yet: creating it needs its permission too
 * @param disabled e.g. while the header can't be saved
 * @param onFill   (reasonIds) => sends the request
 */
export function WholeInvoiceButton({ api, isNew, options, disabled, onFill }) {
  const permissions = usePermissions();
  const allowed = permissions.has(`POST ${api}/{id}/whole-invoice`) && (!isNew || permissions.has(`POST ${api}`));
  const [open, setOpen] = useState(false);
  const [reasonIds, setReasonIds] = useState(NO_REASONS);
  const [error, setError] = useState(null);

  const openDialog = () => {
    setReasonIds(NO_REASONS);
    setError(null);
    setOpen(true);
  };

  const fill = () => {
    const missing = missingReasons(reasonIds);
    if (missing) {
      setError(missing);
      return;
    }
    setOpen(false);
    onFill(reasonIds);
  };

  return <>
    <Permitted allowed={allowed}>
      <Button variant="outlined" startIcon={<AssignmentReturnIcon />} disabled={disabled || !allowed}
        onClick={openDialog} sx={{ flexShrink: 0, height: 40 }}>
        إرجاع الفاتورة كاملة
      </Button>
    </Permitted>
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>إرجاع الفاتورة كاملة</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2 }}>
          يُدخَل في المرتجع كل ما بقي من الفاتورة: كل تشغيلة بما بقي منها بعد المرتجعات المُرحَّلة، والسطر الموجود لها
          يتغير إلى ذلك، ومعها سيريالات قطعها التي لم تُرجَع بعد. تُسجَّل الأسباب المختارة على كل هذه السطور.
        </DialogContentText>
        <ReasonsPicker options={options} value={reasonIds} error={error} autoFocus
          onChange={(next) => {
            setReasonIds(next);
            setError(null);
          }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setOpen(false)}>إلغاء</Button>
        <Button variant="contained" onClick={fill}>إرجاع الفاتورة كاملة</Button>
      </DialogActions>
    </Dialog>
  </>;
}
