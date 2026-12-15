'use client';

import dayjs from 'dayjs';
import useSWR from 'swr';
import { fetchJson } from '@/utils/fetchJson';
import { DISCOUNT_THEN_DISCOUNT } from '@/utils/vatMethods';
import PrintDocument, { Amount, Num, Signatures } from './PrintDocument';
import { DocumentTotals, ProductLines, hasVatLines } from './ProductLines';

/**
 * A purchase invoice's printout (GET /api/purchase-invoices/{id}/print), as the sales invoice's: each product's line
 * with its bonus, what a unit cost without VAT, its batches and their expiry dates, the totals, the total in words, and
 * the supplier's balance before and after it. The discount is named by the supplier's VAT method. It names the
 * supplier's own invoice number and date when it has them. The warehouse keeper signs for the goods.
 */
export default function PurchaseInvoicePrint({ id }) {
  const { data, error } = useSWR(`/api/purchase-invoices/${id}/print`, fetchJson, { revalidateOnFocus: false });
  const invoice = data?.invoice;
  const hasVat = invoice != null && hasVatLines(invoice.lines);

  return <PrintDocument title="فاتورة مشتريات" number={invoice?.id ?? null} error={error}
    mark={invoice != null && invoice.status !== 'POSTED' ? 'مسودة' : null}
    party={{ label: 'المورد', contact: data?.supplier }}
    details={invoice ? [
      { label: 'التاريخ', value: dayjs(invoice.postedAt ?? invoice.createdAt).format('DD/MM/YYYY') },
      { label: 'المخزن', value: invoice.warehouseName },
      ...(invoice.supplierInvoiceNumber ? [{ label: 'فاتورة المورد', value: invoice.supplierInvoiceNumber }] : []),
      ...(invoice.supplierInvoiceDate
        ? [{ label: 'بتاريخ', value: dayjs(invoice.supplierInvoiceDate).format('DD/MM/YYYY') }] : []),
    ] : []}>
    {invoice && <>
      {/* Each line's VAT rather than its rate, when the document has any: the VAT isn't the value × the rate (خصم ثم خصم
          takes it from the minimum discount), so the rate couldn't be checked against the VAT total */}
      <ProductLines lines={invoice.lines} hasVat={false}
        discountHeader={invoice.vatMethod === DISCOUNT_THEN_DISCOUNT ? 'خصم شامل %' : 'خصم %'}
        afterQuantity={[{ key: 'bonus', header: 'بونص', cell: (line) => <Num value={line.bonusQuantity} /> }]}
        beforeValue={[
          ...(hasVat ? [{
          key: 'vatAmount', header: 'الضريبة', cell: (line) => <Amount value={line.vatAmount} />,
        }] : []),
          { key: 'unitCost', header: 'تكلفة الوحدة بدون ض', cell: (line) => <Amount value={line.unitCost} /> },
        ]}
        batchesOf={(line) => line.batches.map((batch) => ({ key: batch.id, ...batch }))} />
      <div className="summary">
        <DocumentTotals document={invoice} hasVat={hasVat} balances={{
          previous: data.previousBalance, after: data.newBalance, afterLabel: 'الرصيد بعد الفاتورة',
        }} />
        {invoice.description && <p className="description">البيان: {invoice.description}</p>}
        <Signatures preparedLabel="أعدها" preparedBy={invoice.postedBy ?? invoice.createdBy} signedBy="أمين المخزن" />
      </div>
    </>}
  </PrintDocument>;
}
