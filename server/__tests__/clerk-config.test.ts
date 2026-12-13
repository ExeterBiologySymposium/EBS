import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let config: typeof import('../clerk-config.js');
try { config = await vite.ssrLoadModule('/server/clerk-config.ts') as typeof config; } finally { await vite.close(); }

const keys = ['CLERK_SECRET_KEY', 'VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_ACCEPTED_ORG_ID', 'CLERK_PENDING_ORG_ID', 'CLERK_AUTHORIZED_PARTIES', 'VERCEL_ENV', 'VERCEL_URL'];

test('the publishable key falls back to the Next.js name', () => {
  assert.equal(config.clerkPublishableKey({ VITE_CLERK_PUBLISHABLE_KEY: 'pk_vite', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_next' }), 'pk_vite');
  assert.equal(config.clerkPublishableKey({ VITE_CLERK_PUBLISHABLE_KEY: '', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_next' }), 'pk_next');
  assert.equal(config.clerkPublishableKey({}), undefined);
});

test('configuration is built once after it succeeds, never after a failure, and omits the secret key', t => {
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  t.after(() => { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } });
  for (const key of keys) delete process.env[key];
  assert.throws(() => config.clerkConfiguration(), /incomplete/);
  Object.assign(process.env, {
    CLERK_SECRET_KEY: 'sk_test_fake', NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_' + Buffer.from('clerk.ebs.test$').toString('base64'),
    CLERK_ACCEPTED_ORG_ID: 'org_accepted', CLERK_PENDING_ORG_ID: 'org_pending', CLERK_AUTHORIZED_PARTIES: 'https://ebs.test, https://www.ebs.test',
  });
  const first = config.clerkConfiguration();
  assert.deepEqual(first.origins, ['https://ebs.test', 'https://www.ebs.test']);
  assert.equal(first.publishableKey, process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  assert.ok(!('secretKey' in first));
  assert.equal(config.clerkConfiguration(), first);
});
