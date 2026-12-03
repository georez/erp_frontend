/*
 * The purchase invoice page's product panels in words: which panels there are, which of them the user has on, what each
 * asks the backend (ProductPanelsService, ProductDetailsService) and its rows, formatted. The panels lay them out
 * (components/forms/document/ProductPanels).
 */
import { amount, NONE, percent, shownDate } from './productDetails.js';

/** The page's panels, in the menu's order: each with its title and the permission it needs (its endpoint). */
export const PANELS = [
  { key: 'details', title: 'تفاصيل الصنف', permission: 'GET /api/purchase-invoices/product-details' },
  { key: 'unposted', title: 'فواتير شراء غير مرحلة', permission: 'GET /api/purchase-invoices/product-unposted' },
  { key: 'purchases', title: 'مشتريات مرحلة', permission: 'GET /api/purchase-invoices/product-purchases' },
  { key: 'sales', title: 'مبيعات مرحلة', permission: 'GET /api/purchase-invoices/product-sales' },
  { key: 'alternatives', title: 'الفاكسات البديلة', permission: 'GET /api/purchase-invoices/{id}/product-alternatives' },
  { key: 'demand', title: 'المبيع والمطلوب', permission: 'GET /api/purchase-invoices/product-demand' },
];

/** Which panels are on until the user chooses: the product details only, as before the others were added. */
export const DEFAULT_SHOWN = Object.fromEntries(PANELS.map((panel) => [panel.key, panel.key === 'details']));

/**
 * Which panels are on, from what was stored (JSON of { key: true/false }); the defaults for a panel the text doesn't
 * name, and for text that isn't such JSON (none stored, or spoiled).
 */
export function shownPanelsFrom(text) {
  let stored = {};
  try {
    const parsed = JSON.parse(text ?? '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      stored = parsed;
    }
  } catch {
    // Not JSON: the defaults
  }
  return Object.fromEntries(PANELS.map(({ key }) => [key,
    typeof stored[key] === 'boolean' ? stored[key] : DEFAULT_SHOWN[key]]));
}

// --- dates ---

/** "YYYY-MM-DD" of the date the days before today (a Date: the user's own day). */
export function daysBefore(days, today = new Date()) {
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
  const twoDigits = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

/** What's wrong with a period ("YYYY-MM-DD" ends, '' for none), or nothing. */
export function periodProblem(from, to) {
  if (!from || !to) {
    return 'اختر بداية الفترة ونهايتها';
  }
  return from > to ? 'بداية الفترة بعد نهايتها' : null;
}

// --- what each panel asks ---

function url(path, params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([name, value]) => {
    if (value != null && value !== '') {
      query.set(name, value);
    }
  });
  return `/api/purchase-invoices/${path}?${query}`;
}

/**
 * Each panel's query, from what the page has: the product, the open invoice (its id, none while new), the dates the
 * panel was given, and the invoice's warehouse when the panel counts that warehouse only. None while there's nothing
 * to ask (no product, a date missing, no invoice for the alternatives).
 */
export const PANEL_URLS = {
  unposted: ({ productId }) => url('product-unposted', { productId }),
  purchases: ({ productId, from, warehouseId }) => (from ? url('product-purchases', { productId, from, warehouseId })
    : null),
  sales: ({ productId, from, warehouseId }) => (from ? url('product-sales', { productId, from, warehouseId }) : null),
  alternatives: ({ productId, invoiceId }) => (invoiceId == null ? null
    : url(`${invoiceId}/product-alternatives`, { productId })),
  demand: ({ productId, from, to, warehouseId }) => (periodProblem(from, to) ? null
    : url('product-demand', { productId, from, to, warehouseId })),
};

// --- their rows ---

const STATUS_TEXT = { DRAFT: 'مسودة', BATCHES: 'تشغيلات' };

/**
 * The unposted purchase invoices as table rows; isOpen marks the invoice open on the page.
 *
 * @param openInvoiceId the page's invoice (none while new)
 */
export function unpostedRows(invoices, openInvoiceId) {
  return invoices.map((invoice) => ({
    key: invoice.purchaseInvoiceId,
    invoice: invoice.purchaseInvoiceId,
    status: STATUS_TEXT[invoice.status] ?? invoice.status,
    supplier: invoice.supplierName,
    date: shownDate(invoice.createdAt),
    quantity: amount(invoice.quantity),
    bonus: amount(invoice.bonusQuantity),
    discount: percent(invoice.discountPercent),
    isOpen: invoice.purchaseInvoiceId === openInvoiceId,
  }));
}

/** The posted purchase invoices as table rows. */
export function purchaseRows(invoices) {
  return invoices.map((invoice) => ({
    key: invoice.purchaseInvoiceId,
    invoice: invoice.purchaseInvoiceId,
    supplier: invoice.supplierName,
    warehouse: invoice.warehouseName,
    date: shownDate(invoice.postedAt),
    quantity: amount(invoice.quantity),
    bonus: amount(invoice.bonusQuantity),
    discount: percent(invoice.discountPercent),
  }));
}

/** The posted sales invoices as table rows. */
export function saleRows(invoices) {
  return invoices.map((invoice) => ({
    key: invoice.salesInvoiceId,
    invoice: invoice.salesInvoiceId,
    warehouse: invoice.warehouseName,
    date: shownDate(invoice.postedAt),
    discount: percent(invoice.discountPercent),
    quantity: amount(invoice.quantity),
  }));
}

/** The alternative offers as table rows. */
export function alternativeRows(alternatives) {
  return alternatives.map((offer) => ({
    key: `${offer.faxId}-${offer.supplierId}`,
    fax: offer.faxId,
    supplier: offer.supplierName,
    supplierProductName: offer.supplierProductName ?? NONE,
    supplierPublicPrice: amount(offer.supplierPublicPrice),
    publicPrice: amount(offer.publicPrice),
    discount: percent(offer.discountPercent),
    productName: offer.productName,
  }));
}

/** What was sold and asked for, as [label, text] rows. */
export function demandRows(demand) {
  return [
    ['المبيع', amount(demand.sold)],
    ['المرتجع', amount(demand.returned)],
    ['صافي المبيع', amount(demand.netSold)],
    ['المطلوب من العملاء (الطلب)', amount(demand.requested)],
  ];
}
