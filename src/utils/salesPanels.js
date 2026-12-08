/*
 * The sales invoice page's panels in words: which panels there are, what each asks the backend (SalesPanelsService) and
 * its rows, formatted. The panels lay them out (components/forms/document/SalesPanels).
 */
import { dateTimeText, defaultShown, periodProblem, urlOf } from './panels.js';
import { amount, NONE, percent, shownDate } from './productDetails.js';

/**
 * The page's panels, in the menu's order: each with its title, the permission it needs (its endpoint), and whether
 * it's on when the page opens (the product details only).
 */
export const SALES_PANELS = [
  { key: 'details', title: 'تفاصيل الصنف', permission: 'GET /api/sales-invoices/product-details', shownByDefault: true },
  { key: 'customerSales', title: 'مبيعات الصنف للعميل', permission: 'GET /api/sales-invoices/customer-product-sales' },
  { key: 'demand', title: 'طلبات العميل التي توفرت', permission: 'GET /api/sales-invoices/available-demand' },
  { key: 'incoming', title: 'الوارد للمخزن', permission: 'GET /api/sales-invoices/incoming-products' },
];

/** Which panels are on when the page opens. */
export const SALES_DEFAULT_SHOWN = defaultShown(SALES_PANELS);

// --- dates ---

/**
 * The latest 06:00 (a Date: the user's own clock): today's from 06:00 on, yesterday's before (the quota day starts
 * then too).
 */
function latestSixAmDate(now) {
  const sixAm = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0);
  if (now < sixAm) {
    sixAm.setDate(sixAm.getDate() - 1);
  }
  return sixAm;
}

/** "YYYY-MM-DDTHH:mm" of the latest 06:00: the day's start. */
export const latestSixAm = (now = new Date()) => dateTimeText(latestSixAmDate(now));

/** "YYYY-MM-DDTHH:mm" of the next 06:00: the day's end, a day after its start. */
export function nextSixAm(now = new Date()) {
  const sixAm = latestSixAmDate(now);
  sixAm.setDate(sixAm.getDate() + 1);
  return dateTimeText(sixAm);
}

// --- what each panel asks ---

const url = (path, params) => urlOf(`/api/sales-invoices/${path}`, params);

/**
 * Each panel's query, from what the page has: the product followed, the invoice's customer and warehouse, the open
 * invoice (none while new) and the dates the panel was given. None while there's nothing to ask: what the panel says
 * instead is noteOf's.
 */
export const SALES_PANEL_URLS = {
  details: ({ productId, warehouseId, customerId, invoiceId }) => (productId == null ? null
    : url('product-details', { productId, warehouseId, customerId, invoiceId })),
  customerSales: ({ productId, customerId, from }) => (productId == null || customerId == null || !from ? null
    : url('customer-product-sales', { customerId, productId, from })),
  demand: ({ customerId, warehouseId, from, invoiceId }) => (customerId == null || warehouseId == null || !from ? null
    : url('available-demand', { customerId, warehouseId, from, invoiceId })),
  incoming: ({ customerId, warehouseId, from, to, invoiceId }) => (customerId == null || warehouseId == null
    || periodProblem(from, to) ? null : url('incoming-products', { warehouseId, customerId, from, to, invoiceId })),
};

/**
 * What a panel says in place of its rows while it has nothing to ask (SALES_PANEL_URLS), or nothing when it has.
 *
 * @param needs which of the page's choices the panel needs: product, customer, warehouse
 */
export function noteOf(needs, { productId, customerId, warehouseId }) {
  if (needs.includes('customer') && customerId == null) {
    return 'اختر العميل';
  }
  if (needs.includes('warehouse') && warehouseId == null) {
    return 'اختر المخزن';
  }
  if (needs.includes('product') && productId == null) {
    return 'اختر صنفاً';
  }
  return null;
}

// --- their rows ---

/**
 * The product's details as [label, text] rows (its name is the panel's title).
 *
 * @param hasCustomer whether the invoice has a customer (the sales discount needs one)
 */
export function salesDetailsRows(details, hasCustomer) {
  const inWarehouse = details.available != null;
  const choose = 'اختر المخزن';
  let salesDiscount = percent(details.salesDiscountPercent);
  if (!inWarehouse) {
    salesDiscount = choose;
  } else if (!hasCustomer) {
    salesDiscount = 'اختر العميل';
  } else if (details.tierDiscountMissing) {
    salesDiscount = 'لا خصم لشريحة العميل في هذا المخزن';
  }
  return [
    ['الشركة المصنعة', details.manufacturerName ?? NONE],
    ['سعر الجمهور', amount(details.publicPrice)],
    ['أقرب صلاحية في المخزن', inWarehouse ? shownDate(details.nearestExpiry) : choose],
    ['المتاح للبيع', inWarehouse ? amount(details.available) : choose],
    ['خصم التكلفة شامل الضريبة', inWarehouse ? percent(details.costDiscountPercent) : choose],
    ['خصم البيع الحالي', salesDiscount],
  ];
}

/** The customer's sales of the product as table rows, as the backend orders them (the latest first). */
export function customerSaleRows(sales) {
  return sales.map((sale) => ({
    key: sale.salesInvoiceId,
    invoice: sale.salesInvoiceId,
    date: shownDate(sale.postedAt),
    quantity: amount(sale.quantity),
    discount: percent(sale.discountPercent),
  }));
}

/**
 * The customer's demand that became available as table rows, as the backend orders them (the latest first), but for
 * the products the open invoice already has a line of.
 *
 * @param invoiceProductIds the open invoice's products
 */
export function demandRows(demand, invoiceProductIds) {
  return demand.filter((row) => !invoiceProductIds.includes(row.productId)).map((row) => ({
    key: row.productId,
    productId: row.productId,
    product: row.productName,
    remaining: amount(row.remainingQuantity),
    date: shownDate(row.postedAt),
    quantity: row.remainingQuantity,
  }));
}

/** The incoming products as table rows, as the backend orders them (the most quota first). */
export function incomingRows(incoming) {
  return incoming.map((row) => ({
    key: row.productId,
    productId: row.productId,
    product: row.productName,
    quota: amount(row.quota),
    // What a click fills in: the quota, when there's some
    quantity: Number(row.quota) > 0 ? row.quota : '',
  }));
}
