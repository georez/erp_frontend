/*
 * The purchase invoice page's product details panel in words (the backend's ProductDetails): what each of its parts
 * shows, formatted. The panel lays them out (components/forms/document/ProductDetailsPanel).
 */
import { Big } from 'bigdecimal.js';
import { formatDecimal } from './decimals.js';

export const NONE = '—';

/** Decimal text formatted (thousands separators); a dash for none. */
export const amount = (value) => (value == null ? NONE : formatDecimal(Big(value)));

/** A percentage: "12.5 %"; a dash for none. */
export const percent = (value) => (value == null ? NONE : `${amount(value)} %`);

/** "dd/mm/yyyy" from the backend's ISO date-time ("2026-12-01T10:05:33.123456"); a dash for none. */
export function shownDate(value) {
  if (value == null) {
    return NONE;
  }
  const [year, month, day] = value.split('T')[0].split('-');
  return `${day}/${month}/${year}`;
}

/** The panel's title: the product's name and our public price. */
export function panelTitle(details) {
  return `${details.productName} · سعر الجمهور ${amount(details.publicPrice)}`;
}

/** The product's own details, as [label, text] rows (its public price is in the panel's title). */
export function productRows(details) {
  return [
    ['الشركة المصنعة', details.manufacturerName],
    ['أقل خصم بيع', percent(details.minSalesDiscountPercent ?? '0')],
    ['الندرة والحيوية', `${details.scarce ? 'نادر' : 'غير نادر'} · ${details.vital ? 'حيوي' : 'غير حيوي'}`],
  ];
}

/**
 * How the supplier's public price compares with ours: SAME, DIFFERENT, or none when the supplier has no price (a code
 * entered by hand).
 */
export function supplierPriceComparison(details) {
  const theirs = details.supplierProduct?.publicPrice;
  if (theirs == null) {
    return null;
  }
  return Big(theirs).compareTo(Big(details.publicPrice)) === 0 ? 'SAME' : 'DIFFERENT';
}

/**
 * What the invoice's supplier calls the product: [label, text] rows, or a message when there's nothing to show. The
 * public price's row carries how it compares with ours (supplierPriceComparison), for its colour.
 *
 * @param hasSupplier whether the invoice has a supplier yet
 */
export function supplierPart(details, hasSupplier) {
  if (!hasSupplier) {
    return { message: 'اختر المورد لعرض اسم الصنف وسعره عنده' };
  }
  const code = details.supplierProduct;
  if (code == null) {
    return { message: 'لا يوجد كود لهذا الصنف عند المورد' };
  }
  return {
    title: `عند المورد: ${code.supplierName}`,
    rows: [
      ['اسم الصنف', code.name ?? NONE],
      ['سعر الجمهور', amount(code.publicPrice), supplierPriceComparison(details)],
      ['الكود', code.code],
    ],
  };
}

/** One purchase discount as a table row; its cells are dashes when there's none. */
function discountRow(label, discount) {
  if (discount == null) {
    return { label, discount: NONE, date: NONE, supplier: NONE, quantity: NONE, invoiceId: null };
  }
  return {
    label,
    discount: percent(discount.discountPercent),
    date: shownDate(discount.postedAt),
    supplier: discount.supplierName,
    quantity: amount(discount.quantity),
    invoiceId: discount.purchaseInvoiceId,
  };
}

/** The highest purchase discount in the period and the latest one, as table rows. */
export function discountRows(details) {
  return [
    discountRow('أعلى خصم شراء', details.bestDiscount),
    discountRow('آخر خصم شراء', details.latestDiscount),
  ];
}

function stockRow(label, stock, costDiscountPercent, isWarehouse) {
  return {
    label,
    isWarehouse,
    onHand: amount(stock.onHand),
    free: amount(stock.free),
    min: amount(stock.minQuantity),
    max: amount(stock.maxQuantity),
    cost: percent(costDiscountPercent),
  };
}

/**
 * The stock and levels in all warehouses, then in the invoice's warehouse when it has one, with the current cost
 * there as a discount (a dash for all warehouses), as table rows; isWarehouse marks the invoice warehouse's.
 */
export function stockRows(details) {
  const rows = [stockRow('كل المخازن', details.allWarehouses, null, false)];
  if (details.warehouse) {
    rows.push(stockRow(details.warehouse.warehouseName, details.warehouse.stock,
      details.warehouse.costDiscountPercent, true));
  }
  return rows;
}

/** The latest sale from the invoice's warehouse, what's left of it after returns, in a line. */
export function latestSaleText(details) {
  if (details.warehouse == null) {
    return 'اختر المخزن';
  }
  const sale = details.latestSale;
  if (sale == null) {
    return 'لا يوجد';
  }
  return `${shownDate(sale.postedAt)} · الكمية ${amount(sale.quantity)} · فاتورة رقم ${sale.salesInvoiceId}`;
}
