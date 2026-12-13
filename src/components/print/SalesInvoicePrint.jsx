'use client';

import dayjs from 'dayjs';
import useSWR from 'swr';
import { fetchJson } from '@/utils/fetchJson';
import PrintDocument, { Amount, Signatures } from './PrintDocument';
import { DocumentTotals, ProductLines, hasVatLines } from './ProductLines';

/**
 * A sales invoice's printout (GET /api/sales-invoices/{id}/print): each product's line with the batches it takes and
 * their expiry dates, the totals, the total in words, and the customer's balance before and after it. Costs aren't
 * printed, nor a line that sold none of what was requested. A draft's batches are those named so far; posting chooses
 * the rest. When no line has VAT, neither the VAT
 * column nor the VAT total is printed. Amounts are rounded to two decimals; quantities and percents are exact.
 */
export default function SalesInvoicePrint({ id }) {
  const { data, error } = useSWR(`/api/sales-invoices/${id}/print`, fetchJson, { revalidateOnFocus: false });
  const invoice = data?.invoice;
  const soldLines = invoice?.lines.filter((line) => line.quantity !== '0') ?? [];
  const hasVat = invoice != null && hasVatLines(soldLines);

  return <PrintDocument invoice title="فاتورة مبيعات" number={invoice?.id ?? null} error={error}
    mark={invoice != null && invoice.status !== 'POSTED' ? 'مسودة' : null}
    party={{ label: 'العميل', contact: data?.customer }}
    details={invoice ? [
      { label: 'التاريخ', value: dayjs(invoice.postedAt ?? invoice.createdAt).format('DD/MM/YYYY') },
      { label: 'المخزن', value: invoice.warehouseName },
      // The packets the goods went out in, once the warehouse has counted them
      ...(invoice.packets != null ? [{
        label: 'الطرود', value: `${invoice.packets} عادي · ${invoice.refrigeratedPackets} ثلاجة`,
      }] : []),
    ] : []}>
    {invoice && <>
      {/* The discount holds the VAT (خصم ثم خصم): each line's VAT, rather than its rate, when the invoice has any;
          each unit's price without it beside the value */}
      <ProductLines lines={soldLines} hasVat={false} discountHeader="خصم شامل %"
        beforeValue={[
          ...(hasVat ? [{
            key: 'vatAmount', header: 'الضريبة', cell: (line) => <Amount value={line.vatAmount} />,
          }] : []),
          { key: 'unitPrice', header: 'سعر الوحدة بدون ض', cell: (line) => <Amount value={line.unitPrice} /> },
        ]}
        batchesOf={(line) => line.batches.map((batch) => ({ key: batch.id, ...batch }))} />
      <div className="summary">
        <DocumentTotals document={invoice} hasVat={hasVat} balances={{
          previous: data.previousBalance, after: data.newBalance, afterLabel: 'الرصيد بعد الفاتورة',
        }} />
        {invoice.description && <p className="description">البيان: {invoice.description}</p>}
        <Signatures preparedLabel="أعدها" preparedBy={invoice.postedBy ?? invoice.createdBy} />
      </div>
    </>}
  </PrintDocument>;
}
