import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeIndexOf, nextHighlight } from './virtualList.js';

const plain = { includeInputInList: false, disableListWrap: false, handleHomeEndKeys: true };

test('activeIndexOf reads the option index MUI names', () => {
  assert.equal(activeIndexOf(':r5:-option-42'), 42);
  assert.equal(activeIndexOf(null), -1);
  assert.equal(activeIndexOf('something-else'), -1);
});

test('arrows step one, wrapping round the ends', () => {
  assert.equal(nextHighlight('ArrowDown', 3, 100, plain), 4);
  assert.equal(nextHighlight('ArrowDown', -1, 100, plain), 0);
  assert.equal(nextHighlight('ArrowDown', 99, 100, plain), 0);
  assert.equal(nextHighlight('ArrowUp', 0, 100, plain), 99);
  assert.equal(nextHighlight('ArrowUp', -1, 100, plain), 99);
});

test('with the input in the list, the ends go to the input, and on from there', () => {
  const withInput = { ...plain, includeInputInList: true };
  assert.equal(nextHighlight('ArrowUp', 0, 100, withInput), -1);
  assert.equal(nextHighlight('ArrowUp', -1, 100, withInput), 99);
  assert.equal(nextHighlight('ArrowDown', 99, 100, withInput), -1);
});

test('without wrapping, the arrows stop at the ends', () => {
  const noWrap = { ...plain, disableListWrap: true };
  assert.equal(nextHighlight('ArrowDown', 99, 100, noWrap), 99);
  assert.equal(nextHighlight('ArrowUp', 0, 100, noWrap), 0);
  assert.equal(nextHighlight('ArrowUp', -1, 100, noWrap), 99);
});

test('pages step five, stopping at the ends', () => {
  assert.equal(nextHighlight('PageDown', 10, 100, plain), 15);
  assert.equal(nextHighlight('PageDown', 97, 100, plain), 99);
  assert.equal(nextHighlight('PageUp', 10, 100, plain), 5);
  assert.equal(nextHighlight('PageUp', 2, 100, plain), 0);
});

test('Home and End go to the ends, when the Autocomplete handles them', () => {
  assert.equal(nextHighlight('Home', 50, 100, plain), 0);
  assert.equal(nextHighlight('End', 50, 100, plain), 99);
  assert.equal(nextHighlight('End', 50, 100, { ...plain, handleHomeEndKeys: false }), null);
});

test('other keys, or an empty list: nothing to go to', () => {
  assert.equal(nextHighlight('a', 3, 100, plain), null);
  assert.equal(nextHighlight('ArrowDown', -1, 0, plain), null);
});
