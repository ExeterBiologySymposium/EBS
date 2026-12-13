import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let store: typeof import('../store.js');
try { store = await vite.ssrLoadModule('/server/content/store.ts') as typeof store; } finally { await vite.close(); }

test('page rows are read for this instance and parsed with nullable publication fields', async () => {
  const calls: unknown[][] = [];
  const editedAt = new Date('2026-12-01T10:00:00Z');
  const content = store.createContentStore(async (text, params) => {
    calls.push(params);
    return [{ schema_version: '3', revision: '2', draft: { a: 1 }, edited_at: editedAt, edited_by: 'user_a', edited_by_name: null, published: null, published_schema_version: null, published_revision: null, published_at: null, published_by: null, published_by_name: null }];
  }, 'ins_a');
  assert.deepEqual(await content.read('faq'), {
    schemaVersion: 3, revision: 2, draft: { a: 1 }, editedAt: '2026-12-01T10:00:00.000Z', editedBy: 'user_a', editedByName: '',
    published: null, publishedSchemaVersion: null, publishedRevision: null, publishedAt: null, publishedBy: null, publishedByName: null,
  });
  assert.deepEqual(calls, [['ins_a', 'faq']]);
});

test('the Neon store is created without connecting', () => {
  const content = store.neonContentStore('postgresql://user:password@db.example.test/neondb', 'ins_a');
  assert.deepEqual(Object.keys(content).sort(), ['publish', 'read', 'saveDraft', 'version', 'versions']);
});
