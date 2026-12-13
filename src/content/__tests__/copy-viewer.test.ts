import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let viewer: typeof import('../copy-viewer');
try { viewer = await vite.ssrLoadModule('/src/content/copy-viewer.ts') as typeof import('../copy-viewer'); } finally { await vite.close(); }

const signedIn = { status: 'signed-in' as const, teamAccess: null };

test('account copy waits until the member state is known', () => {
  assert.deepEqual(viewer.copyViewer('account', { ...signedIn, access: 'checking' }), { ready: false });
  assert.deepEqual(viewer.copyViewer('account', { ...signedIn, access: 'unavailable' }), { ready: false });
  assert.deepEqual(viewer.copyViewer('account', { status: 'loading', access: null, teamAccess: null }), { ready: false });
});

test('account copy is keyed by member and team state', () => {
  assert.deepEqual(viewer.copyViewer('account', { status: 'signed-out', access: null, teamAccess: null }), { ready: true, key: 'account/visitor/none' });
  assert.deepEqual(viewer.copyViewer('account', { ...signedIn, access: 'accepted', teamAccess: 'allowed' }), { ready: true, key: 'account/accepted/allowed' });
  assert.deepEqual(viewer.copyViewer('account', { ...signedIn, access: 'pending', teamAccess: 'checking' }), { ready: true, key: 'account/pending/checking' });
  assert.deepEqual(viewer.copyViewer('account', { ...signedIn, access: null }), { ready: true, key: 'account/pending/none' });
});

test('other audiences share one copy for every viewer', () => {
  for (const audience of ['public', 'accepted', 'team'] as const) {
    assert.deepEqual(viewer.copyViewer(audience, { status: 'signed-out', access: null, teamAccess: null }), { ready: true, key: audience });
  }
});

test('copy is cached per page and viewer, and refreshes are throttled from the last attempt', () => {
  const cache = viewer.createCopyCache<{ content: object }>(15000);
  assert.equal(cache.get('events', 'accepted'), undefined);
  assert.equal(cache.due('events', 'accepted', 0), true);
  cache.attempt('events', 'accepted', 500);
  assert.equal(cache.due('events', 'accepted', 600), false);
  assert.equal(cache.get('events', 'accepted'), undefined);
  cache.set('events', 'accepted', { content: { a: 1 } });
  assert.deepEqual(cache.get('events', 'accepted'), { content: { a: 1 } });
  assert.equal(cache.get('datasets', 'accepted'), undefined);
  assert.equal(cache.due('datasets', 'accepted', 600), true);
  assert.equal(cache.due('events', 'accepted', 500 + 14999), false);
  assert.equal(cache.due('events', 'accepted', 500 + 15000), true);
  cache.delete('events', 'accepted');
  assert.equal(cache.get('events', 'accepted'), undefined);
  assert.equal(cache.due('events', 'accepted', 600), true);
});
