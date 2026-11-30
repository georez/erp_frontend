// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterLoginPath, loginUrlWithoutCredentials } from './loginRedirect.js';

const ORIGIN = 'http://localhost:8080';

test('a page of the site is gone to, with its query', () => {
  assert.equal(afterLoginPath('/dashboard/sales-invoice?invoiceId=4', ORIGIN), '/dashboard/sales-invoice?invoiceId=4');
  assert.equal(afterLoginPath('/print/sales-invoice/4', ORIGIN), '/print/sales-invoice/4');
});

test('no callbackUrl, or another site however it is spelt, goes to the dashboard', () => {
  for (const url of [null, '', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com',
    'javascript:alert(1)']) {
    assert.equal(afterLoginPath(url, ORIGIN), '/dashboard', JSON.stringify(url));
  }
});

test('a login URL holding the username or password loses them, and keeps callbackUrl', () => {
  const cleaned = loginUrlWithoutCredentials(
    new URL(`${ORIGIN}/login?callbackUrl=%2Fdashboard%2Fsales-invoice&username=admin&password=secret`));
  assert.equal(cleaned.href, `${ORIGIN}/login?callbackUrl=%2Fdashboard%2Fsales-invoice`);
  assert.equal(loginUrlWithoutCredentials(new URL(`${ORIGIN}/login?password=`)).href, `${ORIGIN}/login`);
  assert.equal(loginUrlWithoutCredentials(new URL(`${ORIGIN}/login?username=admin`)).href, `${ORIGIN}/login`);
});

test('a login URL without them, or another page, is left alone', () => {
  for (const url of [`${ORIGIN}/login`, `${ORIGIN}/login?callbackUrl=%2Fdashboard`,
    `${ORIGIN}/dashboard/users?username=admin`]) {
    assert.equal(loginUrlWithoutCredentials(new URL(url)), null, url);
  }
});
