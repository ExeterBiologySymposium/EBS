// Run by scripts/tsx-tests.test.mjs. The viewer key and copy cache are covered by copy-viewer.test.ts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext, initialAuth, type AuthState } from '../../auth';
import { EditorialPageCopy, usePageCopyState } from '../page-copy';
import type { EditorialPage } from '../pages';

function Probe() {
  const state = usePageCopyState();
  return <output>{state ? 'copy:' + state.page : 'defaults'}</output>;
}

const render = (page: EditorialPage, auth: Partial<AuthState>) => renderToStaticMarkup(
  <AuthContext.Provider value={{ ...initialAuth, ...auth }}><EditorialPageCopy page={page}><Probe /></EditorialPageCopy></AuthContext.Provider>);

test('the first render shows the built-in copy until the published copy arrives', () => {
  assert.match(render('schedule', { status: 'signed-out' }), /<output>defaults<\/output>/);
  assert.match(render('events', { status: 'signed-in', access: 'accepted', teamAccess: 'checking' }), /<output>defaults<\/output>/);
});

test('only the EBS team sees the edit link, and member pages need accepted access', () => {
  assert.match(render('schedule', { status: 'signed-in', access: 'pending', teamAccess: 'allowed' }), /href="admin.html\?view=content&amp;page=schedule"/);
  assert.doesNotMatch(render('schedule', { status: 'signed-in', access: 'accepted', teamAccess: 'denied' }), /Edit this page/);
  assert.doesNotMatch(render('events', { status: 'signed-in', access: 'pending', teamAccess: 'allowed' }), /Edit this page/);
  assert.match(render('events', { status: 'signed-in', access: 'accepted', teamAccess: 'allowed' }), /href="admin.html\?view=content&amp;page=events"/);
});
