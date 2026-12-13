import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';
// @ts-expect-error The shared JavaScript fixture has no type declarations.
import { fixture } from '../../../scripts/org-fixture.mjs';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let bootstrap: typeof import('../bootstrap.js');
let service: typeof import('../service.js');
try {
  bootstrap = await vite.ssrLoadModule('/server/orgs/bootstrap.ts') as typeof bootstrap;
  service = await vite.ssrLoadModule('/server/orgs/service.ts') as typeof service;
} finally { await vite.close(); }

test('the bootstrap report suggests the shared seat limit and organization ceiling', async () => {
  const fix = fixture(service.createOrganizationService);
  const report = await bootstrap.createOrganizationBootstrap({ gateway: fix.gateway, store: fix.store, config: fix.config }).report();
  assert.deepEqual(report.seeds.map(seed => [seed.id, seed.suggestedLimit]), [['org_pending', 20], ['org_accepted', 20]]);
  assert.equal(report.ceiling, 100);
  assert.equal(report.changesApplied, false);
});
