// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  discountRows, latestSaleText, panelTitle, productRows, shownDate, stockRows, supplierPart, supplierPriceComparison,
} from './productDetails.js';

const DETAILS = {
  productId: 5, productName: 'Panadol', publicPrice: '1250.5', minSalesDiscountPercent: '7.5',
  manufacturerName: 'GSK',
  supplierProduct: { supplierId: 2, supplierName: 'Ibn Sina', code: 'PAN-1', name: 'Panadol 500', publicPrice: '1251' },
  bestDiscount: {
    discountPercent: '25', purchaseInvoiceId: 12, postedAt: '2026-11-03T09:15:00.5', supplierId: 2,
    supplierName: 'Ibn Sina', quantity: '1200',
  },
  latestDiscount: null,
  allWarehouses: { onHand: '80', free: '40', minQuantity: '7', maxQuantity: '16' },
  warehouse: {
    warehouseId: 1, warehouseName: 'Main', costDiscountPercent: '20.125',
    stock: { onHand: '50', free: '40', minQuantity: null, maxQuantity: null },
  },
  latestSale: { salesInvoiceId: 30, postedAt: '2026-12-01T18:00:00', quantity: '7' },
  scarce: true,
  vital: false,
};

test('dates show as dd/mm/yyyy, without their time', () => {
  assert.equal(shownDate('2026-11-03T09:15:00.5'), '03/11/2026');
  assert.equal(shownDate(null), '—');
});

test("the title is the product's name and our public price", () => {
  assert.equal(panelTitle(DETAILS), 'Panadol · سعر الجمهور 1,250.5');
});

test("the product's own details are formatted, a missing minimum discount being 0", () => {
  assert.deepEqual(productRows(DETAILS), [
    ['الشركة المصنعة', 'GSK'],
    ['أقل خصم بيع', '7.5 %'],
    ['الندرة والحيوية', 'نادر · غير حيوي'],
  ]);
  assert.equal(productRows({ ...DETAILS, minSalesDiscountPercent: null })[1][1], '0 %');
});

test("the supplier's part asks for a supplier, says there's no code, or shows their name and price", () => {
  assert.deepEqual(supplierPart(DETAILS, false), { message: 'اختر المورد لعرض اسم الصنف وسعره عنده' });
  assert.deepEqual(supplierPart({ ...DETAILS, supplierProduct: null }, true),
    { message: 'لا يوجد كود لهذا الصنف عند المورد' });
  assert.deepEqual(supplierPart(DETAILS, true), {
    title: 'عند المورد: Ibn Sina',
    rows: [['اسم الصنف', 'Panadol 500'], ['سعر الجمهور', '1,251', 'DIFFERENT'], ['الكود', 'PAN-1']],
  });
  const handEntered = { ...DETAILS.supplierProduct, name: null, publicPrice: null };
  assert.deepEqual(supplierPart({ ...DETAILS, supplierProduct: handEntered }, true).rows.slice(0, 2),
    [['اسم الصنف', '—'], ['سعر الجمهور', '—', null]]);
});

test("the supplier's public price is the same as ours whatever its decimals, different otherwise", () => {
  const priced = (publicPrice) => ({ ...DETAILS, supplierProduct: { ...DETAILS.supplierProduct, publicPrice } });
  assert.equal(supplierPriceComparison(priced('1250.50')), 'SAME');
  assert.equal(supplierPriceComparison(priced('1250.49')), 'DIFFERENT');
  assert.equal(supplierPriceComparison(priced(null)), null);
  assert.equal(supplierPriceComparison({ ...DETAILS, supplierProduct: null }), null);
});

test('each purchase discount has its date, supplier and quantity; one never found is dashes', () => {
  assert.deepEqual(discountRows(DETAILS), [
    {
      label: 'أعلى خصم شراء', discount: '25 %', date: '03/11/2026', supplier: 'Ibn Sina', quantity: '1,200',
      invoiceId: 12,
    },
    { label: 'آخر خصم شراء', discount: '—', date: '—', supplier: '—', quantity: '—', invoiceId: null },
  ]);
});

test("stock is all warehouses' then the invoice warehouse's with its cost, a dash for none", () => {
  assert.deepEqual(stockRows(DETAILS), [
    { label: 'كل المخازن', isWarehouse: false, onHand: '80', free: '40', min: '7', max: '16', cost: '—' },
    { label: 'Main', isWarehouse: true, onHand: '50', free: '40', min: '—', max: '—', cost: '20.125 %' },
  ]);
  const noStock = { ...DETAILS, warehouse: { ...DETAILS.warehouse, costDiscountPercent: null } };
  assert.equal(stockRows(noStock)[1].cost, '—');
  assert.equal(stockRows({ ...DETAILS, warehouse: null }).length, 1);
});

test("the warehouse's latest sale shows its date, quantity and invoice; it needs a warehouse", () => {
  assert.equal(latestSaleText(DETAILS), '01/12/2026 · الكمية 7 · فاتورة رقم 30');
  assert.equal(latestSaleText({ ...DETAILS, latestSale: null }), 'لا يوجد');
  assert.equal(latestSaleText({ ...DETAILS, warehouse: null, latestSale: null }), 'اختر المخزن');
});
