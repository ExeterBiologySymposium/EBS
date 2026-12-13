import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let store: typeof import('../store.js');
try { store = await vite.ssrLoadModule('/server/orgs/store.ts') as typeof store; } finally { await vite.close(); }

const reading = (rows: Record<string, unknown>[]) => store.createOrganizationStore(async () => rows, 'ins_a');

test('registry rows are parsed to pools with the stored values', async () => {
  const rows = [
    { instance_id: 'ins_a', kind: 'accepted', ordinal: 1, operation_id: 'seed-accepted', organization_id: 'org_a', state: 'ready', updated_at: new Date() },
    { instance_id: 'ins_a', kind: 'pending', ordinal: '2', operation_id: 'op-2', organization_id: null, state: 'creating', updated_at: new Date() },
  ];
  assert.deepEqual(await reading(rows).list(), [
    { kind: 'accepted', ordinal: 1, operationId: 'seed-accepted', organizationId: 'org_a', state: 'ready' },
    { kind: 'pending', ordinal: 2, operationId: 'op-2', organizationId: null, state: 'creating' },
  ]);
});

test('a registry row outside the schema is refused rather than trusted', async () => {
  for (const row of [{ kind: 'team', ordinal: 1, operation_id: 'x', organization_id: null, state: 'ready' }, { kind: 'pending', ordinal: 1, operation_id: 'x', organization_id: null, state: 'deleted' }]) {
    await assert.rejects(() => reading([row]).list(), /registry/);
  }
});

test('operation bodies are returned unchanged when they have the stored shape', async () => {
  const body = { id: 'op-1', kind: 'member', destination: 'accepted', organizationId: null, phase: 'planned', userId: 'user_a' };
  assert.equal(await reading([{ body }]).getOperation('user:user_a'), body);
  const invitation = { id: 'op-2', kind: 'invitation', destination: 'pending', organizationId: 'org_p', phase: 'complete', email: 'a@example.test' };
  assert.equal(await reading([{ body: invitation }]).getOperation('email:a@example.test'), invitation);
  assert.equal(await reading([]).getOperation('user:none'), null);
  for (const broken of [null, 'text', { ...body, phase: 'lost' }, { ...body, kind: 'role' }, { ...body, id: 1 }, { ...body, organizationId: 7 }]) {
    await assert.rejects(() => reading([{ body: broken }]).getOperation('user:user_a'), /operation/);
  }
});
