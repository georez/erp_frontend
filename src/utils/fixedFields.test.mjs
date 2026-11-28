// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixedFieldValues, VAT_EXEMPT } from './fixedFields.js';

test('an exempt product has its VAT rate fixed at 0%', () => {
  assert.deepEqual(fixedFieldValues('products', { vat_type: VAT_EXEMPT, vat_percent: '14' }), { vat_percent: '0' });
});

test('a food supplement, another table or no values fix nothing', () => {
  assert.deepEqual(fixedFieldValues('products', { vat_type: 'مكملات غذائية', vat_percent: '14' }), {});
  assert.deepEqual(fixedFieldValues('suppliers', { vat_type: VAT_EXEMPT }), {});
  assert.deepEqual(fixedFieldValues('products', undefined), {});
});
