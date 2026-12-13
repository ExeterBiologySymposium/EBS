// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext, initialAuth, type AuthStatus } from '../../auth';
import { RegistrationStatusContext } from '../../registration-status';
import Register from '../register';

const render = (status: AuthStatus, registration: 'open' | 'closed' = 'open') => renderToStaticMarkup(
  <RegistrationStatusContext.Provider value={registration}>
    <AuthContext.Provider value={{ ...initialAuth, status }}><Register /></AuthContext.Provider>
  </RegistrationStatusContext.Provider>);

test('signed-out visitors see the three registration routes and the help section', () => {
  const html = render('signed-out');
  assert.equal(html.match(/<section><h2>/g)?.length, 3);
  assert.match(html, /<a class="button primary" href="[^"]+">/);
  assert.match(html, /<section class="content-section reading" id="form"><h2>[^<]+<\/h2><p>[^<]*\S <a href="[^"]+">[^<]+<\/a> [^<]*\S <a href="[^"]+">[^<]+<\/a>\.<\/p>/);
});

test('the page waits for sign-in and explains when sign-in is unavailable', () => {
  assert.match(render('loading'), /<h1>Checking your account…<\/h1><p role="status">Please wait while we check your account\.<\/p>/);
  assert.match(render('unavailable'), /<h1>Sign-in unavailable<\/h1><p role="status">Try again later, or contact the EBS team\.<\/p>/);
});

test('closed registration shows the eligibility check instead of the routes', () => {
  const html = render('signed-out', 'closed');
  assert.match(html, /class="registration-focus"/);
  assert.doesNotMatch(html, /registration-routes/);
});
