import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configLoader: 'runner', cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let navigation: typeof import('../navigation');
try { navigation = await vite.ssrLoadModule('/src/navigation.ts') as typeof navigation; } finally { await vite.close(); }

const click = { button: 0, defaultPrevented: false, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
const link = (href: string, extra: { target?: string; download?: boolean } = {}) => ({ href, target: extra.target ?? '', hasAttribute: (name: string) => name === 'download' && !!extra.download });
const current = new URL('https://ebs.test/about.html');

test('only a plain primary click on a same-tab link is handled', () => {
  assert.equal(navigation.plainClick(click, link('faq.html')), true);
  assert.equal(navigation.plainClick(click, link('faq.html', { target: '_self' })), true);
  for (const change of [{ button: 1 }, { defaultPrevented: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) {
    assert.equal(navigation.plainClick({ ...click, ...change }, link('faq.html')), false, JSON.stringify(change));
  }
  assert.equal(navigation.plainClick(click, link('faq.html', { target: '_blank' })), false);
  assert.equal(navigation.plainClick(click, link('faq.html', { download: true })), false);
});

test('eligible links are plain clicks to a known page on this site', () => {
  assert.equal(navigation.eligibleLink(click, link('https://ebs.test/faq.html'), current), true);
  assert.equal(navigation.eligibleLink({ ...click, metaKey: true }, link('https://ebs.test/faq.html'), current), false);
  assert.equal(navigation.eligibleLink(click, link('https://other.test/faq.html'), current), false);
  assert.equal(navigation.eligibleLink(click, link('https://ebs.test/unknown.html'), current), false);
  assert.equal(navigation.eligibleLink(click, link('https://ebs.test/about.html#mission'), current), false);
});

test('scroll positions are written once after scrolling settles, and flushes cancel a pending write', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let writes = 0;
  const memory = navigation.scrollMemory(() => { writes++; }, 200);
  for (let i = 0; i < 50; i++) { memory.schedule(); t.mock.timers.tick(10); }
  assert.equal(writes, 0);
  t.mock.timers.tick(200);
  assert.equal(writes, 1);
  memory.schedule();
  memory.flush();
  assert.equal(writes, 2);
  t.mock.timers.tick(500);
  assert.equal(writes, 2);
  memory.schedule();
  memory.cancel();
  t.mock.timers.tick(500);
  assert.equal(writes, 2);
});
