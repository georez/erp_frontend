// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expiresWithinAMinute } from './tokenExpiry.js';

/** An unsigned token carrying these claims: only its payload is read. */
const token = (claims) => `${btoa(JSON.stringify({ alg: 'none' }))}.${btoa(JSON.stringify(claims))}.`;

test('a token with more than a minute left is kept', () => {
  assert.equal(expiresWithinAMinute(token({ exp: 1000 }), 939), false);
});

test('a token with a minute or less left is renewed', () => {
  assert.equal(expiresWithinAMinute(token({ exp: 1000 }), 940), true);
  assert.equal(expiresWithinAMinute(token({ exp: 1000 }), 2000), true);
});

test('a token without an expiry, or unreadable, is renewed', () => {
  assert.equal(expiresWithinAMinute(token({ sub: 'admin' }), 0), true);
  assert.equal(expiresWithinAMinute('not a token', 0), true);
});
