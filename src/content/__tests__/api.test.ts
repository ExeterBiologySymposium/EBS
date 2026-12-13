import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let api: typeof import('../api');
try { api = await vite.ssrLoadModule('/src/content/api.ts') as typeof api; } finally { await vite.close(); }

test('requests carry a signal that follows the caller and has its own deadline', async t => {
  let sent: AbortSignal | undefined;
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => { sent = init.signal ?? undefined; return Response.json({ ok: true }); });
  const caller = new AbortController();
  assert.deepEqual(await api.contentRequest({ page: 'faq' }, { signal: caller.signal }), { ok: true });
  assert.ok(sent && sent !== caller.signal);
  assert.equal(sent.aborted, false);
  caller.abort();
  assert.equal(sent.aborted, true);
  await api.contentRequest({ page: 'faq' });
  assert.ok(sent instanceof AbortSignal);
});

test('a caller abort is rethrown, and other network failures become a status-0 request error', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Failed to fetch'); });
  const caller = new AbortController();
  caller.abort();
  const aborted = await api.contentRequest({ page: 'faq' }, { signal: caller.signal }).catch((reason: unknown) => reason);
  assert.ok(aborted instanceof TypeError);
  const failed = await api.contentRequest({ page: 'faq' }).catch((reason: unknown) => reason);
  assert.ok(failed instanceof api.ContentRequestError);
  assert.equal(failed.status, 0);
});

test('a non-JSON error page keeps its HTTP status', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('<html>', { status: 502 }));
  const error = await api.contentRequest({ page: 'faq' }).catch((reason: unknown) => reason);
  assert.ok(error instanceof api.ContentRequestError);
  assert.equal(error.status, 502);
});
