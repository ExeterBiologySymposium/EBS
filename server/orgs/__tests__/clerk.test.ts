import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let clerk: typeof import('../clerk.js');
try { clerk = await vite.ssrLoadModule('/server/orgs/clerk.ts') as typeof clerk; } finally { await vite.close(); }

type Client = Parameters<typeof clerk.createClerkOrganizationGateway>[0];
const gateway = (client: unknown) => clerk.createClerkOrganizationGateway(client as Client, 'https://ebs.test/accept-invitation.html', 'pk_live_fake');

test('members skips memberships without public profile data and keeps every field of the rest', async () => {
  const data = [
    { publicUserData: null, createdAt: 1 },
    { publicUserData: { userId: '', firstName: 'No', lastName: 'Id', identifier: 'none@example.test' }, createdAt: 2 },
    { publicUserData: { userId: 'user_a', firstName: 'Ada', lastName: null, identifier: 'ada@example.test' }, createdAt: 3 },
    { publicUserData: { userId: 'user_b', firstName: 'Bo', lastName: 'Lin', identifier: 'bo@example.test' }, createdAt: 4 },
  ];
  const members = await gateway({ organizations: { getOrganizationMembershipList: async () => ({ data, totalCount: data.length }) } }).members('org_a');
  assert.deepEqual(members, [
    { userId: 'user_a', name: 'Ada', identifier: 'ada@example.test', joinedAt: 3 },
    { userId: 'user_b', name: 'Bo Lin', identifier: 'bo@example.test', joinedAt: 4 },
  ]);
});

test('new pool organizations are created with the shared seat limit', async () => {
  const created: Record<string, unknown>[] = [];
  const client = { organizations: { createOrganization: async (input: Record<string, unknown>) => { created.push(input); return { id: 'org_new' }; } } };
  assert.equal(await gateway(client).createOrganization('accepted', 7, { ebsOperationId: 'op' }), 'org_new');
  assert.deepEqual(created, [{ name: 'EBS Accepted 007', maxAllowedMemberships: 20, privateMetadata: { ebsOperationId: 'op' } }]);
});
