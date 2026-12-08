// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateTimeText, periodProblem } from './panels.js';
import {
  customerSaleRows, demandRows, incomingRows, latestSixAm, noteOf, SALES_PANEL_URLS, salesDetailsRows,
  shownSalesPanelsFrom,
} from './salesPanels.js';

test('only the details panel is on until the user chooses; the stored choice is read over the defaults', () => {
  assert.deepEqual(shownSalesPanelsFrom(null), { details: true, customerSales: false, demand: false, incoming: false });
  assert.deepEqual(shownSalesPanelsFrom('{"details":false,"incoming":true,"other":true}'),
    { details: false, customerSales: false, demand: false, incoming: true });
  assert.deepEqual(shownSalesPanelsFrom('spoiled'), shownSalesPanelsFrom(null));
});

test('the latest 06:00 is today\'s from 06:00 on, yesterday\'s before', () => {
  assert.equal(latestSixAm(new Date(2026, 11, 8, 15, 30)), '2026-12-08T06:00');
  assert.equal(latestSixAm(new Date(2026, 11, 8, 6, 0)), '2026-12-08T06:00');
  assert.equal(latestSixAm(new Date(2026, 11, 8, 5, 59)), '2026-12-07T06:00');
  assert.equal(latestSixAm(new Date(2026, 0, 1, 2, 0)), '2025-12-31T06:00');
  assert.equal(dateTimeText(new Date(2026, 1, 3, 9, 5)), '2026-02-03T09:05');
  assert.equal(periodProblem('2026-12-08T06:00', '2026-12-08T05:59'), 'بداية الفترة بعد نهايتها');
});

test('each panel asks its endpoint only once it has what it needs', () => {
  assert.equal(SALES_PANEL_URLS.details({ productId: 5, warehouseId: 2, customerId: null, invoiceId: null }),
    '/api/sales-invoices/product-details?productId=5&warehouseId=2');
  assert.equal(SALES_PANEL_URLS.details({ productId: null }), null);
  assert.equal(SALES_PANEL_URLS.customerSales({ productId: 5, customerId: 3, from: '2026-11-28' }),
    '/api/sales-invoices/customer-product-sales?customerId=3&productId=5&from=2026-11-28');
  assert.equal(SALES_PANEL_URLS.customerSales({ productId: 5, customerId: null, from: '2026-11-28' }), null);
  assert.equal(SALES_PANEL_URLS.demand({ customerId: 3, warehouseId: 2, from: '2026-12-05', invoiceId: 9 }),
    '/api/sales-invoices/available-demand?customerId=3&warehouseId=2&from=2026-12-05&invoiceId=9');
  assert.equal(SALES_PANEL_URLS.demand({ customerId: 3, warehouseId: null, from: '2026-12-05' }), null);
  assert.equal(SALES_PANEL_URLS.incoming({
    customerId: 3, warehouseId: 2, from: '2026-12-08T06:00', to: '2026-12-08T15:30', invoiceId: null,
  }), '/api/sales-invoices/incoming-products?warehouseId=2&customerId=3&from=2026-12-08T06%3A00'
    + '&to=2026-12-08T15%3A30');
  assert.equal(SALES_PANEL_URLS.incoming({ customerId: 3, warehouseId: 2, from: '2026-12-08T16:00',
    to: '2026-12-08T15:30' }), null);
});

test('a panel says what it lacks, the customer first', () => {
  assert.equal(noteOf(['customer', 'warehouse'], { customerId: null, warehouseId: null }), 'اختر العميل');
  assert.equal(noteOf(['customer', 'warehouse'], { customerId: 1, warehouseId: null }), 'اختر المخزن');
  assert.equal(noteOf(['customer'], { customerId: 1, warehouseId: null }), null);
});

test('the details rows, with and without a warehouse and a customer', () => {
  const details = {
    manufacturerName: 'GSK', publicPrice: '100', nearestExpiry: '2029-06-01', available: '1200',
    costDiscountPercent: '26.667', salesDiscountPercent: '21.667', tierDiscountMissing: false,
  };
  assert.deepEqual(salesDetailsRows(details, true), [
    ['الشركة المصنعة', 'GSK'],
    ['سعر الجمهور', '100'],
    ['أقرب صلاحية في المخزن', '01/06/2029'],
    ['المتاح للبيع', '1,200'],
    ['خصم التكلفة شامل الضريبة', '26.667 %'],
    ['خصم البيع الحالي', '21.667 %'],
  ]);
  assert.equal(salesDetailsRows({ ...details, salesDiscountPercent: null }, false)[5][1], 'اختر العميل');
  assert.equal(salesDetailsRows({ ...details, salesDiscountPercent: null, tierDiscountMissing: true }, true)[5][1],
    'لا خصم لشريحة العميل في هذا المخزن');
  const noWarehouse = salesDetailsRows({ ...details, nearestExpiry: null, available: null,
    costDiscountPercent: null, salesDiscountPercent: null }, true);
  assert.equal(noWarehouse[2][1], 'اختر المخزن');
  assert.equal(noWarehouse[5][1], 'اختر المخزن');
  assert.equal(salesDetailsRows({ ...details, nearestExpiry: null, costDiscountPercent: null }, true)[2][1], '—');
});

test('the lists\' rows: the demand leaves out the invoice\'s products; a quota of 0 fills in no quantity', () => {
  assert.deepEqual(customerSaleRows([{ salesInvoiceId: 7, postedAt: '2026-12-01T10:05:00', quantity: '1500',
    discountPercent: '7.5' }]), [{ key: 7, invoice: 7, date: '01/12/2026', quantity: '1,500', discount: '7.5 %' }]);
  const demand = [
    { productId: 1, productName: 'Panadol', remainingQuantity: '5', salesInvoiceId: 9, postedAt: '2026-12-07T09:00:00' },
    { productId: 2, productName: 'Brufen', remainingQuantity: '3', salesInvoiceId: 8, postedAt: '2026-12-06T09:00:00' },
  ];
  assert.deepEqual(demandRows(demand, [2]), [
    { key: 1, productId: 1, product: 'Panadol', remaining: '5', date: '07/12/2026', quantity: '5' },
  ]);
  assert.deepEqual(incomingRows([
    { productId: 1, productName: 'Panadol', quota: '5', available: '8' },
    { productId: 3, productName: 'Aspirin', quota: '0', available: '10' },
  ]).map((row) => [row.product, row.quota, row.quantity]), [['Panadol', '5', '5'], ['Aspirin', '0', '']]);
});
