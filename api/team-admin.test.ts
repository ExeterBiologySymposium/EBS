// Excluded from deployment by .vercelignore: every other file in api/ becomes a function.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
after(() => vite.close());
const { default: endpoint } = await vite.ssrLoadModule('/api/team-admin.ts') as { default: { fetch(request: Request): Promise<Response> } };

const keys = ['EBS_ORG_POOLS_ENABLED', 'VERCEL_ENV', 'CLERK_SECRET_KEY', 'VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'EBS_ORG_INSTANCE_ID',
  'CLERK_TEAM_ORG_ID', 'CLERK_PENDING_ORG_ID', 'CLERK_ACCEPTED_ORG_ID', 'CLERK_AUTHORIZED_PARTIES', 'EBS_ORG_DATABASE_URL', 'EBS_DRIVE_DATABASE_URL'];
const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
function environment(values: Record<string, string>) {
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, values);
}
after(() => { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } });

const status = () => new Request('https://ebs.test/api/team-admin?action=status');
async function configurationFailure(response: Response) {
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { state: 'configuration' });
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
}

test('team administration is unavailable, quietly, while organization pools are disabled', async t => {
  environment({});
  const errors = t.mock.method(console, 'error', () => {});
  await configurationFailure(await endpoint.fetch(status()));
  // A failed setup is not cached: the next request reads the configuration again.
  await configurationFailure(await endpoint.fetch(new Request('https://ebs.test/api/team-admin', { method: 'POST', headers: { origin: 'https://ebs.test', 'content-type': 'application/json' }, body: '{"action":"lookup","email":"a@b.test"}' })));
  assert.equal(errors.mock.callCount(), 0, 'an expected configuration state is not logged');
});

test('incomplete Production pool settings answer configuration without being logged', async t => {
  environment({ EBS_ORG_POOLS_ENABLED: 'true', VERCEL_ENV: 'preview' });
  const errors = t.mock.method(console, 'error', () => {});
  await configurationFailure(await endpoint.fetch(status()));
  assert.equal(errors.mock.callCount(), 0);
});

test('an unexpected setup error still answers configuration, and is logged without details', async t => {
  // Valid pool settings but no authorized origin: member access configuration throws a plain Error.
  environment({
    EBS_ORG_POOLS_ENABLED: 'true', VERCEL_ENV: 'production', CLERK_SECRET_KEY: 'sk_live_test', VITE_CLERK_PUBLISHABLE_KEY: 'pk_live_test',
    EBS_ORG_INSTANCE_ID: 'ins_test', CLERK_TEAM_ORG_ID: 'org_team', CLERK_PENDING_ORG_ID: 'org_pending', CLERK_ACCEPTED_ORG_ID: 'org_accepted',
  });
  const errors = t.mock.method(console, 'error', () => {});
  await configurationFailure(await endpoint.fetch(status()));
  assert.equal(errors.mock.callCount(), 1);
  const line = errors.mock.calls[0].arguments.map(String).join(' ');
  assert.match(line, /team-admin/);
  assert.doesNotMatch(line, /sk_live_test/, 'secrets never reach the log');
});
