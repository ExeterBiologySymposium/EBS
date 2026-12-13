// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { RegistrationStatusContext } from '../../registration-status';
import Faq from '../faq';

test('the FAQ contact form posts to Web3Forms with the shared access key', () => {
  const html = renderToStaticMarkup(<RegistrationStatusContext.Provider value="open"><Faq /></RegistrationStatusContext.Provider>);
  assert.match(html, /action="https:\/\/api.web3forms.com\/submit"/);
  assert.match(html, /name="access_key" value="2f40a3e9-3780-44bd-94c6-0762a55f64fb"/);
});
