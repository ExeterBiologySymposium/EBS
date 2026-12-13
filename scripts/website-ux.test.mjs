import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { siteNavigation, registrationDestination, showStudentRegistration } from '../src/site-navigation.ts';
import { readSubmission, saveSubmission } from '../src/application-progress-store.ts';

test('member links stay behind Accepted access and registration has a signed-in destination', () => {
  for (const access of [null, 'checking', 'pending', 'unavailable']) {
    assert.ok(!siteNavigation(access, true).some(group => group.label === 'Member resources'));
  }
  const member = siteNavigation('accepted', true).find(group => group.label === 'Member resources');
  assert.ok(member.links.some(link => link.href === 'events.html'));
  assert.equal(registrationDestination(false), 'register.html');
  assert.equal(registrationDestination(true), 'account.html');
  assert.equal(showStudentRegistration(null, true), true);
  assert.equal(showStudentRegistration('pending', true), true);
  assert.equal(showStudentRegistration('accepted', true), false);
});

test('application self-check persists, reverses, and is scoped to this account and event', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  assert.equal(readSubmission(storage, 'student-a'), false);
  saveSubmission(storage, 'student-a', true);
  assert.equal(readSubmission(storage, 'student-a'), true);
  assert.equal(readSubmission(storage, 'student-b'), false);
  assert.ok([...values.keys()].every(key => key.includes('2027')));
  saveSubmission(storage, 'student-a', false);
  assert.equal(readSubmission(storage, 'student-a'), false);
  assert.equal(values.size, 0);
});

test('retired pages are absent from navigation, search, the sitemap and site links', async () => {
  const vite = await createServer({ configLoader: 'runner', cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  let site, navigation;
  try {
    site = await vite.ssrLoadModule('/src/site.tsx');
    navigation = await vite.ssrLoadModule('/src/navigation.ts');
  } finally { await vite.close(); }
  const search = JSON.parse(await readFile(new URL('../src/search-data.json', import.meta.url), 'utf8'));
  const sitemap = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
  const pages = ['index.html', 'faq.html'].map(page => [page, renderToStaticMarkup(h(site.App, { page }))]);
  for (const retired of ['projects', 'resources', 'python', 'rstudio', 'opensource', 'datascience']) {
    const route = retired + '.html';
    assert.equal(navigation.pageForUrl(new URL('https://ebs.test/' + route)), null, route);
    assert.ok(!search.some(entry => entry.url === route), route);
    assert.ok(!sitemap.includes('/' + route + '</loc>'), route);
    for (const [page, html] of pages) assert.ok(!html.includes('href="' + route + '"'), page + ' links to ' + route);
  }
});
