import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let endpoint: { fetch(request: Request): Promise<Response> };
try { endpoint = (await vite.ssrLoadModule('/api/team-admin.ts')).default; } finally { await vite.close(); }

const live = {
  EBS_ORG_POOLS_ENABLED: 'true', VERCEL_ENV: 'production', CLERK_SECRET_KEY: 'sk_live_fake', VITE_CLERK_PUBLISHABLE_KEY: 'pk_live_fake',
  CLERK_TEAM_ORG_ID: 'org_team', CLERK_PENDING_ORG_ID: 'org_pending', CLERK_ACCEPTED_ORG_ID: 'org_accepted', EBS_ORG_INSTANCE_ID: 'ins_production',
};
const names = [...Object.keys(live), 'CLERK_AUTHORIZED_PARTIES', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'VERCEL_URL'];

test('configuration errors are answered per request as 503 configuration; only unexpected ones are logged', async t => {
  const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => { for (const name of names) { if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name]; } });
  for (const name of names) delete process.env[name];
  const lines: unknown[] = [];
  t.mock.method(console, 'error', (line: unknown) => { lines.push(line); });
  const read = async () => {
    const response = await endpoint.fetch(new Request('https://ebs.test/api/team-admin?action=status'));
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    return [response.status, await response.json()];
  };
  // Pools disabled: an expected configuration state, not logged.
  assert.deepEqual(await read(), [503, { state: 'configuration' }]);
  assert.equal(lines.length, 0);
  // Pools enabled but Clerk origins missing: unexpected, logged, still not cached.
  Object.assign(process.env, live);
  assert.deepEqual(await read(), [503, { state: 'configuration' }]);
  assert.deepEqual(await read(), [503, { state: 'configuration' }]);
  assert.deepEqual(lines, Array(2).fill('[ebs:team-admin.configuration] unexpected error: Error Member access configuration is incomplete.'));
});
