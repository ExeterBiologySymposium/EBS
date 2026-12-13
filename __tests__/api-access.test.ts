import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let endpoint: { fetch(request: Request): Promise<Response> };
try { endpoint = (await vite.ssrLoadModule('/api/access.ts')).default; } finally { await vite.close(); }

test('the access endpoint routes POST to enrollment and every other method to status', async () => {
  const put = await endpoint.fetch(new Request('https://ebs.test/api/access', { method: 'PUT' }));
  assert.deepEqual([put.status, put.headers.get('allow'), await put.json()], [405, 'GET, POST', { access: 'unavailable' }]);
  const crossSite = await endpoint.fetch(new Request('https://ebs.test/api/access', { method: 'POST', headers: { Origin: 'https://evil.test' } }));
  assert.deepEqual([crossSite.status, await crossSite.json()], [403, { access: 'unavailable' }]);
});

test('missing member access configuration is logged and reported as unavailable on every request', async t => {
  const names = ['CLERK_SECRET_KEY', 'VITE_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'];
  const saved = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => { for (const name of names) { if (saved[name] === undefined) delete process.env[name]; else process.env[name] = saved[name]; } });
  for (const name of names) delete process.env[name];
  const lines: unknown[] = [];
  t.mock.method(console, 'error', (line: unknown) => { lines.push(line); });
  for (let i = 0; i < 2; i++) {
    const response = await endpoint.fetch(new Request('https://ebs.test/api/access'));
    assert.deepEqual([response.status, await response.json()], [503, { access: 'unavailable' }]);
  }
  assert.deepEqual(lines, Array(2).fill('[ebs:access.status] unexpected error: Error Member access configuration is incomplete.'));
});
