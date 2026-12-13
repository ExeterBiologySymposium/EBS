import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

// Vite compiles the parameter properties that Node's type stripping cannot run.
const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let types: typeof import('../types.js');
try { types = await vite.ssrLoadModule('/server/orgs/types.ts') as typeof types; } finally { await vite.close(); }

test('pool limits are named once and keep their production values', () => {
  // Pool recovery matches organizations by seat limit, so this value must not drift.
  assert.equal(types.POOL_SEAT_LIMIT, 20);
  assert.equal(types.ORGANIZATION_CEILING, 100);
  assert.equal(types.PAGE_SIZE, 25);
  assert.equal(types.PROVIDER_BATCH, 4);
});

test('OrganizationProblem defaults to 503 and keeps its state', () => {
  const problem = new types.OrganizationProblem('configuration');
  assert.deepEqual([problem.state, problem.status, problem.message], ['configuration', 503, 'configuration']);
  assert.equal(new types.OrganizationProblem('processing', 202).status, 202);
});
