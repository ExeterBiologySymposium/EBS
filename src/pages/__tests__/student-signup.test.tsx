// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { RegistrationStatusContext } from '../../registration-status';
import StudentSignup from '../student-signup';

const render = (registration: 'open' | 'closed') => renderToStaticMarkup(
  <RegistrationStatusContext.Provider value={registration}><StudentSignup /></RegistrationStatusContext.Provider>);

test('open registration states the deadline before the application', () => {
  assert.match(render('open'), /<p>Student registration closes <time dateTime="2026-12-11">December 11, 2026<\/time> at midnight Eastern, at the end of the day\.<\/p>/);
});

test('closed registration shows the eligibility check instead of the deadline', () => {
  const html = render('closed');
  assert.match(html, /Individual research-program registration is closed\./);
  assert.doesNotMatch(html, /Student registration closes/);
});
