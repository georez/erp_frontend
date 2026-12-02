// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrangedOrder } from './columnOrder.js';

const DESIGNED = ['product', 'quantity', 'bonus', 'price', 'delete'];

test('without a move of the user\'s, the designed order', () => {
  assert.deepEqual(arrangedOrder(DESIGNED, null), DESIGNED);
});

test('the user\'s order is kept', () => {
  assert.deepEqual(arrangedOrder(DESIGNED, ['product', 'bonus', 'quantity', 'delete', 'price']),
    ['product', 'bonus', 'quantity', 'delete', 'price']);
});

test('a new column goes right after the one it follows in the design, several in a row in their order', () => {
  // The bonus was moved before the quantity; the batches phase adds "batched" after the bonus
  assert.deepEqual(arrangedOrder(['product', 'quantity', 'bonus', 'batched', 'price', 'delete'],
    ['product', 'bonus', 'quantity', 'price', 'delete']),
  ['product', 'bonus', 'batched', 'quantity', 'price', 'delete']);
  assert.deepEqual(arrangedOrder(['product', 'quantity', 'suggested', 'difference', 'bonus', 'price', 'delete'],
    ['quantity', 'product', 'bonus', 'price', 'delete']),
  ['quantity', 'suggested', 'difference', 'product', 'bonus', 'price', 'delete']);
});

test('a new first column goes first, and a column gone is left out', () => {
  assert.deepEqual(arrangedOrder(['serial', 'product', 'quantity'], ['quantity', 'product', 'bonus']),
    ['serial', 'quantity', 'product']);
});
