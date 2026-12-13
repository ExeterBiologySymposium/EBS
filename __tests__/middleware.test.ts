import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let middleware: (request: Request) => Promise<Response>;
try { middleware = (await vite.ssrLoadModule('/middleware.ts')).default; } finally { await vite.close(); }

test('public pages continue without private headers; account pages continue as private', async () => {
  const home = await middleware(new Request('https://ebs.test/schedule.html'));
  assert.equal(home.headers.get('x-middleware-next'), '1');
  assert.equal(home.headers.get('cache-control'), null);
  const account = await middleware(new Request('https://ebs.test/account.html'));
  assert.equal(account.headers.get('x-middleware-next'), '1');
  assert.match(account.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(account.headers.get('vary'), 'Cookie, Authorization');
});

test('protected pages fail closed when member access cannot be checked', async t => {
  const names = ['CLERK_SECRET_KEY', 'VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'];
  const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => { for (const name of names) { if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name]; } });
  for (const name of names) delete process.env[name];
  t.mock.method(console, 'error', () => {});
  for (let i = 0; i < 2; i++) {
    const response = await middleware(new Request('https://ebs.test/datasets.html'));
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { access: 'unavailable' });
  }
});
