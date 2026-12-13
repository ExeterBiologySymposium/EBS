import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';
// @ts-expect-error The shared JavaScript fixture has no type declarations.
import { fixture } from '../../../scripts/org-fixture.mjs';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let service: typeof import('../service.js');
try { service = await vite.ssrLoadModule('/server/orgs/service.ts') as typeof service; } finally { await vite.close(); }

function counted() {
  const fix = fixture(service.createOrganizationService);
  const original = fix.gateway.instance;
  const counts = { instance: 0, memberships: 0 };
  fix.gateway.instance = async () => { counts.instance++; return original(); };
  const memberships = fix.gateway.userMemberships;
  fix.gateway.userMemberships = async (id: string) => { counts.memberships++; return memberships(id); };
  return { fix, counts };
}

test('the production instance is verified once per service, but Team is re-checked on every write', async () => {
  const { fix, counts } = counted();
  assert.equal(await fix.service.isTeam('user_staff'), true);
  assert.equal(await fix.service.isTeam('user_staff'), true);
  assert.equal(counts.instance, 1);
  const before = counts.memberships;
  await fix.service.invite('new@example.test', 'pending', 'user_staff');
  assert.equal(counts.instance, 1);
  assert.ok(counts.memberships > before, 'write() still checks the actor is on the Team');
  // A Team member removed after the instance check can no longer write.
  fix.organizations.get('org_team').members = [];
  await assert.rejects(() => fix.service.invite('other@example.test', 'pending', 'user_staff'), (error: { state?: string }) => error.state === 'forbidden');
});

test('a failed instance verification is not cached', async () => {
  const { fix, counts } = counted();
  let failures = 1;
  const original = fix.gateway.instance;
  fix.gateway.instance = async () => { if (failures-- > 0) { counts.instance++; throw new Error('network'); } return original(); };
  await assert.rejects(() => fix.service.isTeam('user_staff'), /network/);
  assert.equal(await fix.service.isTeam('user_staff'), true);
  assert.equal(await fix.service.isTeam('user_staff'), true);
  assert.equal(counts.instance, 2);
});

test('availability counts unfinished pools as reservations against the organization ceiling', async () => {
  const fix = fixture(service.createOrganizationService);
  for (const org of ['org_pending', 'org_accepted']) fix.organizations.get(org).members = Array.from({ length: 20 }, (_, i) => ({ userId: 'user_' + i }));
  assert.deepEqual(await fix.service.availability(), { pending: 'will-create', accepted: 'will-create' });
  fix.pools.push({ kind: 'pending', ordinal: 2, operationId: 'op-lost', organizationId: null, state: 'needs-review' });
  assert.deepEqual(await fix.service.availability(), { pending: 'needs-review', accepted: 'will-create' });
  for (let i = 0; i < 96; i++) fix.organizations.set('org_extra' + i, { id: 'org_extra' + i, name: 'Other', limit: 20, metadata: {}, members: [], invitations: [] });
  // 3 seeds + 96 others + 1 reservation reach the ceiling of 100.
  assert.deepEqual(await fix.service.availability(), { pending: 'needs-review', accepted: 'capacity-reached' });
});
