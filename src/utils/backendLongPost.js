import http from 'node:http';
import https from 'node:https';

// As long as Apache (ProxyTimeout in deploy/apache/erp.conf) and the /api rewrite (next.config's proxyTimeout) wait
const LONG_WAIT_MS = 600_000;

/**
 * POSTs to the backend and waits up to 10 minutes for its answer: a report returns every row and may take that long.
 * fetch can't: it gives up after 5 minutes without an answer (Node's headersTimeout), while Apache would still wait.
 * Server-side only.
 *
 * @param {string} url  the backend URL
 * @param {Object<string, string>} headers  the request's headers
 * @param {string} body  the request's body
 * @returns {Promise<Response>} the backend's answer, read whole, as fetch gives it; rejects when the backend can't be
 *   reached or doesn't answer in time
 */
export function backendLongPost(url, headers, body) {
  const client = url.startsWith('https:') ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(url, { method: 'POST', headers, timeout: LONG_WAIT_MS }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('error', reject);
      response.on('end', () => {
        const status = response.statusCode;
        // A Response with status 204 or 304 may not have a body, not even an empty one
        const content = status === 204 || status === 304 ? null : Buffer.concat(chunks);
        const contentType = response.headers['content-type'];
        resolve(new Response(content, { status, headers: contentType ? { 'Content-Type': contentType } : {} }));
      });
    });
    request.on('timeout', () => request.destroy(new Error(`No answer from the backend in ${LONG_WAIT_MS / 1000} s`)));
    request.on('error', reject);
    request.end(body);
  });
}
