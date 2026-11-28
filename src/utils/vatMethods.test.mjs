// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_VAT_METHOD, purchaseDiscountLabel, purchaseReturnDiscountLabel } from './vatMethods.js';

test('under خصم ثم خصم the discount holds the bonus and the VAT', () => {
  assert.equal(purchaseDiscountLabel(DEFAULT_VAT_METHOD), 'الخصم شامل البونص والضريبة %');
});

test('an invoice posted before VAT methods has a plain discount', () => {
  assert.equal(purchaseDiscountLabel(null), 'الخصم %');
});

test("a return's discount is its invoice's, or typed VAT included without one", () => {
  assert.equal(purchaseReturnDiscountLabel(DEFAULT_VAT_METHOD, true), 'الخصم شامل البونص والضريبة %');
  assert.equal(purchaseReturnDiscountLabel(DEFAULT_VAT_METHOD, false), 'الخصم شامل الضريبة %');
  assert.equal(purchaseReturnDiscountLabel(null, true), 'الخصم %');
});
