import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let handlers: typeof import('../handlers.js');
let defaults: typeof import('../defaults.js');
let model: typeof import('../../../src/content/model.js');
let types: typeof import('../../orgs/types.js');
try {
  handlers = await vite.ssrLoadModule('/server/content/handlers.ts') as typeof handlers;
  defaults = await vite.ssrLoadModule('/server/content/defaults.ts') as typeof defaults;
  model = await vite.ssrLoadModule('/src/content/model.ts') as typeof model;
  types = await vite.ssrLoadModule('/server/orgs/types.ts') as typeof types;
} finally { await vite.close(); }

type Dependencies = Parameters<typeof handlers.createContentHandlers>[0];
type Store = ReturnType<Dependencies['store']>;
const origin = 'https://ebs.test';
function content(store: Partial<Store>, actor: string | null = null, isTeam: Dependencies['isTeam'] = async user => user === 'user_team') {
  return handlers.createContentHandlers({
    enabled: true, authenticate: async () => actor, isTeam, isAccepted: async () => false,
    editorName: async () => 'Editor', store: () => store as Store, initial: page => defaults.initialContent[page],
  });
}
const logged = (t: { mock: { method: (object: object, name: string, implementation: (line: unknown) => void) => unknown } }) => {
  const lines: unknown[] = [];
  t.mock.method(console, 'error', (line: unknown) => { lines.push(line); });
  return lines;
};

test('content responses name the allowed methods and are never sniffed', async () => {
  const response = await content({})(new Request(origin + '/api/page-content?page=faq', { method: 'PUT' }));
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, POST');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(await response.json(), { error: 'Method not allowed.', state: 'method-not-allowed' });
});

test('an unexpected storage failure is logged once and reported as unavailable', async t => {
  const lines = logged(t);
  const response = await content({ read: async () => { throw new TypeError('database down'); } })(new Request(origin + '/api/page-content?page=faq'));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).state, 'unavailable');
  assert.deepEqual(lines, ['[ebs:content] unexpected error: TypeError database down']);
});

test('expected content problems are answered without logging', async t => {
  const lines = logged(t);
  const signedOut = await content({})(new Request(origin + '/api/page-content?page=faq&action=edit'));
  assert.equal(signedOut.status, 401);
  const crossSite = await content({}, 'user_team')(new Request(origin + '/api/page-content?page=faq&action=save', { method: 'POST', headers: { origin: 'https://evil.test', 'content-type': 'application/json' }, body: '{}' }));
  assert.deepEqual([crossSite.status, (await crossSite.json()).state], [403, 'blocked-origin']);
  const invalid = await content({}, 'user_team')(new Request(origin + '/api/page-content?page=faq&action=save', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '[]' }));
  assert.deepEqual([invalid.status, (await invalid.json()).state], [400, 'invalid-request']);
  assert.equal(lines.length, 0);
});

test('disabled organization pools answer as unavailable without logging; other failures still log once', async t => {
  const lines = logged(t);
  const edit = new Request(origin + '/api/page-content?page=faq&action=edit');
  const disabled = await content({}, 'user_team', async () => { throw new types.OrganizationProblem('configuration'); })(edit);
  assert.deepEqual([disabled.status, (await disabled.json()).state], [503, 'unavailable']);
  assert.equal(lines.length, 0);
  const broken = await content({}, 'user_team', async () => { throw new Error('provider down'); })(new Request(edit.url));
  assert.deepEqual([broken.status, (await broken.json()).state], [503, 'unavailable']);
  assert.deepEqual(lines, ['[ebs:content] unexpected error: Error provider down']);
});

test('stored content that no longer validates is logged and served as unavailable', async t => {
  const lines = logged(t);
  const version = model.CONTENT_SCHEMA_VERSION;
  const row = { schemaVersion: version, revision: 3, draft: {}, editedAt: '', editedBy: 'user_team', editedByName: '', published: { broken: true }, publishedSchemaVersion: version, publishedRevision: 3, publishedAt: '', publishedBy: 'user_team', publishedByName: '' };
  const response = await content({ read: async () => row })(new Request(origin + '/api/page-content?page=faq'));
  assert.equal(response.status, 503);
  assert.equal(lines.length, 1);
  assert.match(String(lines[0]), /^\[ebs:content\.stored\] unexpected error: ContentValidationError /);
});
