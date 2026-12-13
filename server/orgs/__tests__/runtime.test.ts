import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let runtime: typeof import('../runtime.js');
try { runtime = await vite.ssrLoadModule('/server/orgs/runtime.ts') as typeof runtime; } finally { await vite.close(); }

const live = {
  VERCEL_ENV: 'production', CLERK_SECRET_KEY: 'sk_live_fake', CLERK_TEAM_ORG_ID: 'org_team', CLERK_PENDING_ORG_ID: 'org_pending',
  CLERK_ACCEPTED_ORG_ID: 'org_accepted', EBS_ORG_INSTANCE_ID: 'ins_production',
};

test('production configuration accepts the publishable key under either name', () => {
  for (const name of ['VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY']) {
    assert.equal(runtime.productionPoolConfiguration({ ...live, [name]: 'pk_live_fake' }).teamId, 'org_team', name);
  }
  assert.throws(() => runtime.productionPoolConfiguration(live), (error: { state?: string }) => error.state === 'configuration');
});

test('the organization runtime is built once after it succeeds and never cached after a failure', t => {
  const env = {
    ...live, EBS_ORG_POOLS_ENABLED: 'true', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_' + Buffer.from('clerk.ebs.test$').toString('base64'),
    CLERK_AUTHORIZED_PARTIES: 'https://ebs.test', EBS_DRIVE_DATABASE_URL: 'postgresql://user:password@db.example.test/neondb',
  };
  const names = [...Object.keys(env), 'VITE_CLERK_PUBLISHABLE_KEY', 'EBS_ORG_DATABASE_URL', 'VERCEL_URL'];
  const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => { for (const name of names) { if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name]; } });
  for (const name of names) delete process.env[name];
  assert.throws(() => runtime.organizationRuntime(), (error: { state?: string }) => error.state === 'configuration');
  Object.assign(process.env, env);
  const first = runtime.organizationRuntime();
  assert.equal(first.config.instanceId, 'ins_production');
  assert.equal(runtime.organizationRuntime(), first);
  assert.equal(runtime.organizationRuntime().service, first.service);
});
