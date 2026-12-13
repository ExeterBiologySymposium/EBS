// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext, initialAuth } from '../../auth';
import { RegistrationStatusContext } from '../../registration-status';
import AccountPage from '../account';

const render = (access: 'pending' | 'accepted', registration: 'open' | 'closed') => renderToStaticMarkup(
  <RegistrationStatusContext.Provider value={registration}>
    <AuthContext.Provider value={{ ...initialAuth, status: 'signed-in', access }}><AccountPage /></AuthContext.Provider>
  </RegistrationStatusContext.Provider>);

test('pending accounts see the registration deadline only while registration is open', () => {
  assert.match(render('pending', 'open'), /<p>Student registration closes <time dateTime="2026-12-11">December 11, 2026<\/time> at midnight Eastern, at the end of the day\.<\/p>/);
  assert.doesNotMatch(render('pending', 'closed'), /Student registration closes/);
});

test('accepted accounts see the research question deadline', () => {
  assert.match(render('accepted', 'closed'), /Finalize your research question by <time dateTime="2026-12-18">Friday, December 18, 2026<\/time>\./);
});
