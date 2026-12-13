import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let handlers: typeof import('../handlers.js');
let types: typeof import('../types.js');
try {
  handlers = await vite.ssrLoadModule('/server/orgs/handlers.ts') as typeof handlers;
  types = await vite.ssrLoadModule('/server/orgs/types.ts') as typeof types;
} finally { await vite.close(); }

type Service = Parameters<typeof handlers.createAdminHandlers>[0]['service'];
const get = (query: string) => new Request('https://ebs.test/api/team-admin?' + query);
const noLinks = { get: async () => null, set: async () => {} };
function admin(service: Partial<Service>) {
  return handlers.createAdminHandlers({ authenticate: async () => 'user_staff', service: { isTeam: async () => true, ...service } as Service, teamId: 'org_team', folderLinks: noLinks });
}

test('admin responses are private, sniff-proof and name the allowed methods', async () => {
  const response = await admin({}).fetch(new Request('https://ebs.test/api/team-admin', { method: 'DELETE' }));
  assert.deepEqual([response.status, response.headers.get('allow'), await response.json()], [405, 'GET, POST', { state: 'method-not-allowed' }]);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(handlers.adminResponse(202, {}).headers.get('retry-after'), '5');
});

test('an unknown member group is rejected rather than falling into another action', async () => {
  const response = await admin({ listMembers: assert.fail }).fetch(get('action=members&group=team'));
  assert.deepEqual([response.status, await response.json()], [400, { state: 'invalid-request' }]);
});

test('only unexpected errors are logged; organization problems keep their own status', async t => {
  const lines: unknown[] = [];
  t.mock.method(console, 'error', (line: unknown) => { lines.push(line); });
  const expected = await admin({ availability: async () => { throw new types.OrganizationProblem('capacity', 409); } }).fetch(get('action=availability'));
  assert.deepEqual([expected.status, await expected.json()], [409, { state: 'capacity' }]);
  assert.equal(lines.length, 0);
  const unexpected = await admin({ availability: async () => { throw new TypeError('boom'); } }).fetch(get('action=availability'));
  assert.deepEqual([unexpected.status, await unexpected.json()], [503, { state: 'unavailable' }]);
  assert.deepEqual(lines, ['[ebs:team-admin] unexpected error: TypeError boom']);
});
