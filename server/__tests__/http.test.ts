import assert from 'node:assert/strict';
import { test } from 'node:test';

// Loaded by URL so Node's type stripping runs the TypeScript source directly.
const http: typeof import('../http.js') = await import(new URL('../http.ts', import.meta.url).href);

const post = (body: string, headers: Record<string, string> = {}) =>
  new Request('https://ebs.test/api/example', { method: 'POST', headers: { Origin: 'https://ebs.test', 'Content-Type': 'application/json', ...headers }, body });
const fail = (status: 400 | 413) => Object.assign(new Error('rejected'), { status });

test('privateJson is never cached or sniffed and adds only the requested headers', async () => {
  const response = http.privateJson(405, { state: 'method-not-allowed' }, { Allow: 'GET' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('cache-control'), 'private, no-store, max-age=0');
  assert.equal(response.headers.get('cdn-cache-control'), 'no-store');
  assert.equal(response.headers.get('vercel-cdn-cache-control'), 'no-store');
  assert.equal(response.headers.get('vary'), 'Cookie, Authorization');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('allow'), 'GET');
  assert.deepEqual(await response.json(), { state: 'method-not-allowed' });
  assert.equal(http.privateJson(200, {}).headers.get('allow'), null);
});

test('same-origin and JSON checks accept only exact matches', () => {
  assert.equal(http.isSameOrigin(post('{}')), true);
  assert.equal(http.isSameOrigin(post('{}', { Origin: 'https://evil.test' })), false);
  assert.equal(http.isSameOrigin(new Request('https://ebs.test/api/example')), false);
  assert.equal(http.isJsonRequest(post('{}', { 'Content-Type': 'Application/JSON; charset=utf-8' })), true);
  assert.equal(http.isJsonRequest(post('{}', { 'Content-Type': 'text/plain' })), false);
  assert.equal(http.isJsonRequest(new Request('https://ebs.test/api/example')), false);
});

test('readJsonBody returns objects and maps oversized or malformed bodies to the caller error', async () => {
  assert.deepEqual(await http.readJsonBody(post('{"a":1}'), 4096, fail), { a: 1 });
  for (const [body, status] of [['{', 400], ['[]', 400], ['null', 400], ['"text"', 400], [' '.repeat(5000), 413]] as const) {
    await assert.rejects(() => http.readJsonBody(post(body), 4096, fail), (error: { status?: number }) => error.status === status, body.slice(0, 10));
  }
  const declared = post('{}', { 'Content-Length': '5000' });
  await assert.rejects(() => http.readJsonBody(declared, 4096, fail), (error: { status?: number }) => error.status === 413);
  await assert.rejects(() => http.readJsonBody(new Request('https://ebs.test/api/example'), 4096, fail), (error: { status?: number }) => error.status === 400);
});

test('logUnexpected writes one line without the error object or email addresses', t => {
  const lines: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { lines.push(args); });
  const error = Object.assign(new Error('User student@example.test\nwas not found'), { status: 404, code: 'not_found', meta: { body: 'secret' } });
  http.logUnexpected('team-admin', error);
  http.logUnexpected('access', 'plain failure');
  assert.equal(lines.length, 2);
  assert.ok(lines.every(args => args.length === 1 && typeof args[0] === 'string' && !String(args[0]).includes('\n')));
  assert.equal(lines[0][0], '[ebs:team-admin] unexpected error: Error code=not_found status=404 User [email] was not found');
  assert.equal(lines[1][0], '[ebs:access] unexpected error: string');
  assert.ok(!String(lines[0][0]).includes('secret'));
});
