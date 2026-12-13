import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let check: typeof import('../access-check');
try { check = await vite.ssrLoadModule('/src/access-check.ts') as typeof import('../access-check'); } finally { await vite.close(); }

type Call = { method: string; url: string };
function server(t: import('node:test').TestContext, replies: Record<string, () => Response>) {
  const calls: Call[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url });
    const reply = replies[method];
    if (!reply) throw new Error('Unexpected ' + method);
    return reply();
  });
  return calls;
}

test('accepted and pending members are read with GET and never enrolled', async t => {
  for (const access of ['accepted', 'pending'] as const) {
    const calls = server(t, { GET: () => Response.json({ access }) });
    assert.equal(await check.checkMemberAccess(new AbortController().signal), access);
    assert.deepEqual(calls, [{ method: 'GET', url: '/api/access' }]);
  }
});

test('an unassigned account is enrolled exactly once with POST', async t => {
  const calls = server(t, { GET: () => Response.json({ access: 'unassigned' }), POST: () => Response.json({ access: 'pending' }) });
  assert.equal(await check.checkMemberAccess(new AbortController().signal), 'pending');
  assert.deepEqual(calls.map(call => call.method), ['GET', 'POST']);
});

test('unexpected answers are reported as unavailable', async t => {
  server(t, { GET: () => Response.json({ access: 'unassigned' }), POST: () => Response.json({ access: 'unassigned' }) });
  assert.equal(await check.checkMemberAccess(new AbortController().signal), 'unavailable');
});

test('failed checks throw with the HTTP status so callers can tell lost access from a transient failure', async t => {
  for (const [status, transient] of [[401, false], [403, false], [503, true], [502, true]] as const) {
    server(t, { GET: () => Response.json({ access: 'unavailable' }, { status }) });
    const error = await check.checkMemberAccess(new AbortController().signal).catch((reason: unknown) => reason);
    assert.ok(error instanceof check.AccessCheckError, String(status));
    assert.equal(error.status, status);
    assert.equal(check.transientFailure(error), transient, String(status));
  }
  assert.equal(check.transientFailure(new TypeError('Failed to fetch')), true);
});

test('refresh triggers that fire together are coalesced into one', () => {
  let now = 1000;
  let runs = 0;
  const refresh = check.coalesced(() => { runs++; }, 1000, () => now);
  refresh(); refresh();
  assert.equal(runs, 1);
  now += 999; refresh();
  assert.equal(runs, 1);
  now += 1; refresh();
  assert.equal(runs, 2);
});

test('revalidation keeps a resolved answer and shows checking only when nothing is resolved', () => {
  assert.equal(check.keepWhileRevalidating({ userId: 'u', access: 'accepted' }, 'u'), true);
  assert.equal(check.keepWhileRevalidating({ userId: 'u', access: 'pending' }, 'u'), true);
  assert.equal(check.keepWhileRevalidating({ userId: 'u', access: 'unavailable' }, 'u'), false);
  assert.equal(check.keepWhileRevalidating({ userId: 'u', access: 'checking' }, 'u'), false);
  assert.equal(check.keepWhileRevalidating({ userId: 'other', access: 'accepted' }, 'u'), false);
  assert.equal(check.keepWhileRevalidating({ userId: 'u', access: 'allowed' }, 'u'), true);
  assert.equal(check.keepWhileRevalidating({ userId: 'u', access: 'denied' }, 'u'), true);
});
