// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VAT_METHOD, discountFieldLabel, purchaseDiscountLabel, purchaseReturnDiscountLabel, SALES_DISCOUNT_LABEL,
} from './vatMethods.js';

test('under خصم ثم خصم the discount holds the bonus and the VAT', () => {
  assert.equal(purchaseDiscountLabel(DEFAULT_VAT_METHOD), 'الخصم شامل البونص والضريبة %');
});

test('an invoice posted before VAT methods has a plain discount', () => {
  assert.equal(purchaseDiscountLabel(null), 'الخصم %');
});

test("a taxed product's discount field holds the VAT; an exempt one's, or none chosen yet, is plain", () => {
  assert.equal(discountFieldLabel({ value: 1 }, SALES_DISCOUNT_LABEL), 'الخصم %');
  assert.equal(discountFieldLabel({ value: 1 }, 'خصم التكلفة شامل الضريبة %', 'خصم التكلفة %'), 'خصم التكلفة %');
  assert.equal(discountFieldLabel({ value: 2, taxed: true }, SALES_DISCOUNT_LABEL), SALES_DISCOUNT_LABEL);
  assert.equal(discountFieldLabel(undefined, SALES_DISCOUNT_LABEL), 'الخصم %');
});

test("a return's discount is its invoice's, or typed VAT included without one", () => {
  assert.equal(purchaseReturnDiscountLabel(DEFAULT_VAT_METHOD, true), 'الخصم شامل البونص والضريبة %');
  assert.equal(purchaseReturnDiscountLabel(DEFAULT_VAT_METHOD, false), 'الخصم شامل الضريبة %');
  assert.equal(purchaseReturnDiscountLabel(null, true), 'الخصم %');
});
