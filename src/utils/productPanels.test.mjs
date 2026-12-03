// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  alternativeRows, daysBefore, DEFAULT_SHOWN, demandRows, PANEL_URLS, PANELS, periodProblem, purchaseRows, saleRows,
  shownPanelsFrom, unpostedRows,
} from './productPanels.js';

test('only the details panel is on until the user chooses', () => {
  assert.deepEqual(DEFAULT_SHOWN, {
    details: true, unposted: false, purchases: false, sales: false, alternatives: false, demand: false,
  });
  assert.equal(PANELS.length, 6);
});

test('the stored choice is read over the defaults; spoiled text gives the defaults', () => {
  assert.deepEqual(shownPanelsFrom(null), DEFAULT_SHOWN);
  assert.deepEqual(shownPanelsFrom('not json'), DEFAULT_SHOWN);
  assert.deepEqual(shownPanelsFrom('[true]'), DEFAULT_SHOWN);
  const stored = shownPanelsFrom('{"details":false,"sales":true,"unknown":true,"demand":"yes"}');
  assert.equal(stored.details, false);
  assert.equal(stored.sales, true);
  assert.equal(stored.demand, false, 'not a boolean: the default');
  assert.equal('unknown' in stored, false);
});

test('a date the days before today, across a month and a year', () => {
  assert.equal(daysBefore(30, new Date(2026, 11, 3)), '2026-11-03');
  assert.equal(daysBefore(10, new Date(2026, 0, 5)), '2025-12-26');
  assert.equal(daysBefore(0, new Date(2026, 1, 9, 23, 59)), '2026-02-09');
});

test('a period needs both ends, the start not after the end', () => {
  assert.equal(periodProblem('2026-11-23', '2026-12-03'), null);
  assert.equal(periodProblem('2026-12-03', '2026-12-03'), null);
  assert.equal(periodProblem('2026-12-04', '2026-12-03'), 'بداية الفترة بعد نهايتها');
  assert.equal(periodProblem('', '2026-12-03'), 'اختر بداية الفترة ونهايتها');
});

test('each panel asks its endpoint, with the warehouse only when given, and nothing without what it needs', () => {
  assert.equal(PANEL_URLS.unposted({ productId: 5 }), '/api/purchase-invoices/product-unposted?productId=5');
  assert.equal(PANEL_URLS.purchases({ productId: 5, from: '2026-11-03', warehouseId: null }),
    '/api/purchase-invoices/product-purchases?productId=5&from=2026-11-03');
  assert.equal(PANEL_URLS.sales({ productId: 5, from: '2026-11-23', warehouseId: 2 }),
    '/api/purchase-invoices/product-sales?productId=5&from=2026-11-23&warehouseId=2');
  assert.equal(PANEL_URLS.sales({ productId: 5, from: '' }), null);
  assert.equal(PANEL_URLS.alternatives({ productId: 5, invoiceId: 12 }),
    '/api/purchase-invoices/12/product-alternatives?productId=5');
  assert.equal(PANEL_URLS.alternatives({ productId: 5, invoiceId: null }), null);
  assert.equal(PANEL_URLS.demand({ productId: 5, from: '2026-11-23', to: '2026-12-03' }),
    '/api/purchase-invoices/product-demand?productId=5&from=2026-11-23&to=2026-12-03');
  assert.equal(PANEL_URLS.demand({ productId: 5, from: '2026-12-04', to: '2026-12-03' }), null);
});

test('unposted purchases show their status in words and mark the open invoice', () => {
  const rows = unpostedRows([
    { purchaseInvoiceId: 12, status: 'BATCHES', supplierId: 2, supplierName: 'Ibn Sina',
      createdAt: '2026-12-01T10:05:33.1', quantity: '1200', bonusQuantity: '0', discountPercent: '12.5' },
    { purchaseInvoiceId: 14, status: 'DRAFT', supplierId: 3, supplierName: 'Pharco',
      createdAt: '2026-12-02T08:00:00', quantity: '5', bonusQuantity: '1', discountPercent: '20' },
  ], 14);
  assert.deepEqual(rows[0], {
    key: 12, invoice: 12, status: 'تشغيلات', supplier: 'Ibn Sina', date: '01/12/2026', quantity: '1,200',
    bonus: '0', discount: '12.5 %', isOpen: false,
  });
  assert.equal(rows[1].status, 'مسودة');
  assert.equal(rows[1].isOpen, true);
});

test('posted purchases and sales as rows', () => {
  assert.deepEqual(purchaseRows([{ purchaseInvoiceId: 3, supplierId: 2, supplierName: 'Ibn Sina', warehouseId: 1,
    warehouseName: 'Main', postedAt: '2026-11-20T12:00:00', quantity: '20', bonusQuantity: '2',
    discountPercent: '22.5' }]), [{ key: 3, invoice: 3, supplier: 'Ibn Sina', warehouse: 'Main', date: '20/11/2026',
    quantity: '20', bonus: '2', discount: '22.5 %' }]);
  assert.deepEqual(saleRows([{ salesInvoiceId: 30, warehouseId: 1, warehouseName: 'Main',
    postedAt: '2026-12-01T18:00:00', discountPercent: '5', quantity: '7' }]), [{ key: 30, invoice: 30,
    warehouse: 'Main', date: '01/12/2026', discount: '5 %', quantity: '7' }]);
});

test('alternatives as rows; a fax line without a name shows a dash', () => {
  assert.deepEqual(alternativeRows([{ faxId: 4, importedAt: '2026-12-01T09:00:00', supplierId: 2,
    supplierName: 'Ibn Sina', supplierProductName: null, supplierPublicPrice: '99', discountPercent: '24.5',
    productId: 5, productName: 'Panadol', publicPrice: '100' }]), [{ key: '4-2', fax: 4, supplier: 'Ibn Sina',
    supplierProductName: '—', supplierPublicPrice: '99', publicPrice: '100', discount: '24.5 %',
    productName: 'Panadol' }]);
});

test('demand as labelled rows', () => {
  assert.deepEqual(demandRows({ sold: '1500', returned: '3', netSold: '1497', requested: '1800' }), [
    ['المبيع', '1,500'],
    ['المرتجع', '3'],
    ['صافي المبيع', '1,497'],
    ['المطلوب من العملاء (الطلب)', '1,800'],
  ]);
});
