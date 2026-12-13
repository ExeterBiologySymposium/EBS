import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let access: typeof import('../access.js');
let types: typeof import('../orgs/types.js');
try {
  access = await vite.ssrLoadModule('/server/access.ts') as typeof access;
  types = await vite.ssrLoadModule('/server/orgs/types.ts') as typeof types;
} finally { await vite.close(); }

type Membership = 'accepted' | 'pending' | 'unassigned';
function handlers(userId: string | null, membership: Membership = 'pending', failure?: Error) {
  return access.createAccessHandlers({
    authenticate: async () => { if (failure) throw failure; return userId; },
    membership: async () => membership,
    enrollPending: async () => {},
  });
}

test('blocked member pages report the real membership state', async () => {
  const blocked = new Request('https://ebs.test/protected-assets/file.png');
  for (const [userId, membership, status, state] of [[null, 'pending', 401, 'signed-out'], ['user_1', 'pending', 403, 'pending'], ['user_1', 'unassigned', 403, 'unassigned']] as const) {
    const response = await handlers(userId, membership).protect(blocked);
    assert.equal(response?.status, status);
    assert.deepEqual(await response?.json(), { access: state });
    assert.equal(response?.headers.get('x-content-type-options'), 'nosniff');
  }
});

test('member page redirects return to the canonical page however the path is written', async () => {
  for (const path of ['/datasets.html', '/DATASETS.html;x', '/%64atasets/', '/python.html']) {
    const response = await handlers(null).protect(new Request('https://ebs.test' + path));
    const page = path.toLowerCase().includes('python') ? 'python' : 'datasets';
    assert.equal(response?.status, 303, path);
    assert.equal(response?.headers.get('location'), '/register.html?' + new URLSearchParams({ access: 'required', returnTo: `/${page}.html` }), path);
    assert.match(response?.headers.get('cache-control') ?? '', /no-store/);
  }
  assert.equal(await handlers('user_1', 'accepted').protect(new Request('https://ebs.test/datasets.html')), null);
});

test('status and enrollment keep their methods, origin check and private responses', async () => {
  const put = await handlers('user_1').status(new Request('https://ebs.test/api/access', { method: 'PUT' }));
  assert.equal(put.status, 405);
  assert.equal(put.headers.get('allow'), 'GET, POST');
  assert.deepEqual(await put.json(), { access: 'unavailable' });
  const crossSite = await handlers('user_1').enroll(new Request('https://ebs.test/api/access', { method: 'POST', headers: { Origin: 'https://evil.test' } }));
  assert.equal(crossSite.status, 403);
  const ok = await handlers('user_1').status(new Request('https://ebs.test/api/access'));
  assert.deepEqual([ok.status, await ok.json()], [200, { access: 'pending' }]);
});

test('unexpected failures become 503 and are logged without details', async t => {
  const lines: unknown[] = [];
  t.mock.method(console, 'error', (line: unknown) => { lines.push(line); });
  const failing = handlers(null, 'pending', new Error('provider down for student@example.test'));
  const responses = [
    await failing.status(new Request('https://ebs.test/api/access')),
    await failing.enroll(new Request('https://ebs.test/api/access', { method: 'POST', headers: { Origin: 'https://ebs.test' } })),
    await failing.protect(new Request('https://ebs.test/datasets.html')),
    await failing.protect(new Request('https://ebs.test/register.html')),
  ];
  assert.deepEqual(responses.map(response => response?.status), [503, 503, 503, 503]);
  assert.equal(lines.length, 4);
  assert.ok(lines.every(line => typeof line === 'string' && line.startsWith('[ebs:access') && !line.includes('student@example.test')));
  // Disabled organization pools are an expected configuration state: still 503, but not logged.
  const disabled = handlers(null, 'pending', new types.OrganizationProblem('configuration'));
  assert.equal((await disabled.status(new Request('https://ebs.test/api/access'))).status, 503);
  assert.equal(lines.length, 4);
});
