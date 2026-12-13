import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let runtime: typeof import('../runtime.js');
try { runtime = await vite.ssrLoadModule('/server/content/runtime.ts') as typeof runtime; } finally { await vite.close(); }

const database = 'postgresql://user:password@db.example.test/neondb';

test('content storage reads the injected environment, including the older database name', () => {
  for (const env of [{ EBS_ORG_DATABASE_URL: database }, { EBS_DRIVE_DATABASE_URL: database }]) {
    const content = runtime.contentRuntime({ ...env, EBS_CONTENT_ENABLED: 'true', EBS_ORG_INSTANCE_ID: 'ins_a' });
    assert.equal(content.enabled, true);
    const first = content.store();
    assert.equal(typeof first.read, 'function');
    assert.equal(content.store(), first, 'the store is reused for the function instance');
  }
});

test('missing or malformed storage settings are a configuration problem every time', () => {
  for (const env of [{ EBS_ORG_INSTANCE_ID: 'ins_a' }, { EBS_ORG_DATABASE_URL: database }, { EBS_ORG_DATABASE_URL: database, EBS_ORG_INSTANCE_ID: 'org_a' }]) {
    const content = runtime.contentRuntime(env);
    assert.equal(content.enabled, false);
    for (let i = 0; i < 2; i++) assert.throws(() => content.store(), (error: { state?: string }) => error.state === 'configuration');
  }
});
