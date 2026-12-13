// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessNotice, AuthContext, initialAuth, type AuthStatus, type MemberAccess } from '../auth';

const render = (status: AuthStatus, access: MemberAccess, asPage = false) => renderToStaticMarkup(
  <AuthContext.Provider value={{ ...initialAuth, status, access }}><AccessNotice asPage={asPage} /></AuthContext.Provider>);

test('the access notice shows a checking state while auth or membership loads', () => {
  for (const html of [render('loading', null), render('signed-in', 'checking')]) {
    assert.match(html, /<h2 id="member-access-title">Checking your access…<\/h2>/);
    assert.match(html, /Please wait while we check your membership\./);
    assert.match(html, /<div class="actions"><\/div>/);
  }
});

test('signed-out visitors are asked to sign in or create an account', () => {
  const html = render('signed-out', null, true);
  assert.match(html, /<h1 id="member-access-title">Access to EBS resources<\/h1>/);
  assert.match(html, />Sign in<\/button><button class="button secondary" type="button">Create an account<\/button>/);
});

test('accepted members get the member links; pending members only a re-check', () => {
  const accepted = render('signed-in', 'accepted');
  assert.match(accepted, /Your account is accepted/);
  assert.match(accepted, /Check access again<\/button><a class="button" href="datasets.html">Dataset library<\/a><a class="button" href="events.html">Events<\/a>/);
  const pending = render('signed-in', 'pending');
  assert.match(pending, /Your account is pending approval/);
  assert.match(pending, /check your approval status from your Account page/);
  assert.doesNotMatch(pending, /datasets.html/);
});

test('an unavailable membership check says so and still offers a re-check', () => {
  const html = render('signed-in', 'unavailable');
  assert.match(html, /Access check unavailable/);
  assert.match(html, /We could not verify your membership\./);
  assert.match(html, /Check access again/);
  assert.match(render('unavailable', null), /<div class="actions"><\/div>/);
});
