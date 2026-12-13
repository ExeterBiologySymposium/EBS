import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let folders: typeof import('../participant-folders.js');
let types: typeof import('../orgs/types.js');
try {
  folders = await vite.ssrLoadModule('/server/participant-folders.ts') as typeof folders;
  types = await vite.ssrLoadModule('/server/orgs/types.ts') as typeof types;
} finally { await vite.close(); }

const request = (method = 'GET') => new Request('https://ebs.test/api/participant-folder', { method });

test('participant folder responses are private and not sniffable', async () => {
  const handler = folders.createFolderHandlers({ authenticate: async () => 'user_1', membership: async () => 'accepted', getLink: async () => null });
  const response = await handler.fetch(request());
  assert.deepEqual([response.status, await response.json()], [200, { state: 'empty' }]);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const post = await handler.fetch(request('POST'));
  assert.deepEqual([post.status, post.headers.get('allow'), await post.json()], [405, 'GET', { state: 'method-not-allowed' }]);
  assert.match(post.headers.get('cache-control') ?? '', /no-store/);
});

test('an unexpected failure is logged once and reported as unavailable', async t => {
  const lines: unknown[] = [];
  t.mock.method(console, 'error', (line: unknown) => { lines.push(line); });
  const handler = folders.createFolderHandlers({ authenticate: async () => 'user_1', membership: async () => 'accepted', getLink: async () => { throw new Error('Clerk timeout'); } });
  const response = await handler.fetch(request());
  assert.deepEqual([response.status, await response.json()], [503, { state: 'unavailable' }]);
  assert.deepEqual(lines, ['[ebs:participant-folder] unexpected error: Error Clerk timeout']);
  // Disabled organization pools are an expected configuration state: still 503, but not logged.
  const disabled = folders.createFolderHandlers({ authenticate: async () => 'user_1', membership: async () => { throw new types.OrganizationProblem('configuration'); }, getLink: async () => null });
  assert.equal((await disabled.fetch(request())).status, 503);
  assert.equal(lines.length, 1);
});
