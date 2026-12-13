// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { RegistrationDeadline } from '../registration-deadline';

test('the student registration deadline sentence reads from the shared deadline', () => {
  assert.equal(renderToStaticMarkup(<RegistrationDeadline />),
    '<p>Student registration closes <time dateTime="2026-12-11">December 11, 2026</time> at midnight Eastern, at the end of the day.</p>');
});
