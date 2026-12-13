import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let api: typeof import('../admin-api');
try { api = await vite.ssrLoadModule('/src/admin-api.ts') as typeof import('../admin-api'); } finally { await vite.close(); }

function respond(t: import('node:test').TestContext, response: () => Response | Promise<Response>) {
  t.mock.method(globalThis, 'fetch', async () => response());
}

test('a gateway error page is reported as the server being unavailable, not a connection problem', async t => {
  respond(t, () => new Response('<html>Bad gateway</html>', { status: 502, headers: { 'Content-Type': 'text/html' } }));
  const error = await api.adminRequest('action=availability').catch((reason: unknown) => reason);
  assert.ok(error instanceof api.AdminRequestError);
  assert.deepEqual([error.status, error.state], [502, 'unavailable']);
  assert.equal(api.adminMessage(error), 'The request could not be completed. Try again.');
});

test('a 202 response means the update is still processing and is not treated as success', async t => {
  respond(t, () => Response.json({ state: 'processing' }, { status: 202 }));
  const error = await api.adminRequest('', { body: { action: 'accept', userId: 'user_1' } }).catch((reason: unknown) => reason);
  assert.ok(error instanceof api.AdminRequestError);
  assert.deepEqual([error.status, error.state], [202, 'processing']);
  assert.equal(api.lostTeamAccess(error), false);
});

test('401 and 403 responses report lost team access', async t => {
  for (const status of [401, 403]) {
    respond(t, () => Response.json({ state: 'denied' }, { status }));
    const error = await api.adminRequest('action=members').catch((reason: unknown) => reason);
    assert.equal(api.lostTeamAccess(error), true, String(status));
  }
});

test('a successful JSON response is returned as-is', async t => {
  respond(t, () => Response.json({ folderUrl: null }));
  assert.deepEqual(await api.adminRequest('action=folder-link&userId=u'), { folderUrl: null });
});

test('a non-JSON success body is reported as unavailable', async t => {
  respond(t, () => new Response('ok', { status: 200 }));
  const error = await api.adminRequest('action=members').catch((reason: unknown) => reason);
  assert.ok(error instanceof api.AdminRequestError);
  assert.deepEqual([error.status, error.state], [200, 'unavailable']);
});

test('a network failure keeps the connection message', async t => {
  respond(t, () => { throw new TypeError('Failed to fetch'); });
  const error = await api.adminRequest('action=members').catch((reason: unknown) => reason);
  assert.equal(error instanceof api.AdminRequestError, false);
  assert.match(api.adminMessage(error), /Check your connection/);
});
