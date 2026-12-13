// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext, initialAuth, type AuthStatus } from '../../auth';
import { EditorialPreview } from '../../content/page-copy';
import AcceptInvitation from '../accept-invitation';

const render = (status: AuthStatus) => renderToStaticMarkup(<AuthContext.Provider value={{ ...initialAuth, status }}><AcceptInvitation /></AuthContext.Provider>);

test('the invitation page shows loading and unavailable states before sign-in is ready', () => {
  assert.match(render('loading'), /<p role="status">Loading invitation sign-in…<\/p><p><a href="[^"]+">[^<]+<\/a> · <a href="[^"]+">[^<]+<\/a><\/p>/);
  assert.match(render('unavailable'), /<p role="status">Sign-in is unavailable\. Reload this page to try again\.<\/p>/);
  assert.match(render('signed-out'), /<p role="status">Loading invitation sign-in…<\/p>/);
});

test('editor previews show a disabled button instead of the sign-in form', () => {
  const html = renderToStaticMarkup(<EditorialPreview page="accept-invitation" content={{}} workspace="draft"><AcceptInvitation /></EditorialPreview>);
  assert.match(html, /<button type="button" disabled="">Continue with invitation<\/button>/);
});
