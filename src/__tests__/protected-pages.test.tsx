// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext, initialAuth, type AuthState } from '../auth';
import { ProtectedPage } from '../protected-pages';

const render = (page: string, auth: Partial<AuthState>) => renderToStaticMarkup(
  <AuthContext.Provider value={{ ...initialAuth, ...auth }}><ProtectedPage page={page} /></AuthContext.Provider>);

test('member pages show the access notice until the account is accepted', () => {
  for (const access of ['checking', 'pending', 'unavailable'] as const) {
    const html = render('datasets.html', { status: 'signed-in', access });
    assert.match(html, /id="member-access-title"/, access);
    assert.doesNotMatch(html, /Member portal/, access);
  }
});

test('accepted members get the member page inside its own editorial copy', () => {
  for (const page of ['datasets.html', 'events.html']) {
    const html = render(page, { status: 'signed-in', access: 'accepted', teamAccess: 'allowed' });
    assert.match(html, /aria-label="Member portal"/, page);
    assert.match(html, new RegExp(`page=${page.replace('.html', '')}"`), page);
  }
});
