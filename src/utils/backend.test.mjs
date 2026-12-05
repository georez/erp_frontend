// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserHeaders } from './backend.js';

test("the browser's X-Forwarded-For and User-Agent are passed on to the backend", () => {
  // As Apache sends it: whatever the client claimed, then the address Apache saw
  const headers = new Headers({ 'x-forwarded-for': '198.51.100.1, 203.0.113.7', 'user-agent': 'Mozilla/5.0 Chrome' });
  assert.deepEqual(browserHeaders(headers),
    { 'X-Forwarded-For': '198.51.100.1, 203.0.113.7', 'User-Agent': 'Mozilla/5.0 Chrome' });
});

test("nothing is added for what the browser's request hasn't", () => {
  assert.deepEqual(browserHeaders(new Headers()), {});
  assert.deepEqual(browserHeaders(new Headers({ 'x-forwarded-for': '', 'user-agent': '' })), {});
  assert.deepEqual(browserHeaders(new Headers({ 'user-agent': 'curl/8' })), { 'User-Agent': 'curl/8' });
});

test('the backend address defaults to the local backend and can be set with BACKEND_URL', async () => {
  const previous = process.env.BACKEND_URL;
  try {
    delete process.env.BACKEND_URL;
    const local = await import(`./backend.js?default=${Date.now()}`);
    assert.equal(local.BACKEND_URL, 'http://127.0.0.1:4000');

    process.env.BACKEND_URL = 'http://backend:4000';
    const docker = await import(`./backend.js?docker=${Date.now()}`);
    assert.equal(docker.BACKEND_URL, 'http://backend:4000');
  } finally {
    if (previous === undefined) {
      delete process.env.BACKEND_URL;
    } else {
      process.env.BACKEND_URL = previous;
    }
  }
});
