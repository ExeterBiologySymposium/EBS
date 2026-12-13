// Run by scripts/tsx-tests.test.mjs. The presenter form link appears only after a choice, which needs a DOM;
// urls.test.ts checks the shared presenterForm constant it links to.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClosedStudentRegistration, RegistrationAudience } from '../registration-eligibility';
import { RegistrationStatusContext } from '../registration-status';

const render = (registration: 'open' | 'closed', element: React.ReactNode) =>
  renderToStaticMarkup(<RegistrationStatusContext.Provider value={registration}>{element}</RegistrationStatusContext.Provider>);

test('closed registration starts with the route choice and no form link', () => {
  const html = render('closed', <ClosedStudentRegistration />);
  assert.match(html, /Individual research-program registration is closed\./);
  assert.match(html, /<option value="present">Present completed research<\/option>/);
  assert.doesNotMatch(html, /forms\.gle/);
});

test('registration audiences show their content directly only while registration is open', () => {
  const content = <p>School form</p>;
  assert.equal(render('open', <RegistrationAudience audience="I represent a school">{content}</RegistrationAudience>), '<p>School form</p>');
  const closed = render('closed', <RegistrationAudience audience="I represent a school">{content}</RegistrationAudience>);
  assert.match(closed, /<option value="continue">I represent a school<\/option>/);
  assert.doesNotMatch(closed, /School form/);
});
