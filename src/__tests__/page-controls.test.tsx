// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { EditorialPreview } from '../content/page-copy';
import { ContactForm, hcaptchaSiteKey, web3formsAccessKey } from '../page-controls';
import { RegistrationStatusContext } from '../registration-status';

const render = (element: React.ReactNode) => renderToStaticMarkup(<RegistrationStatusContext.Provider value="open">{element}</RegistrationStatusContext.Provider>);

test('the contact form posts to Web3Forms with the public access key', () => {
  const html = render(<ContactForm />);
  assert.match(html, /<form id="contact-form"[^>]* action="https:\/\/api.web3forms.com\/submit" method="POST"/);
  assert.ok(html.includes(`<input type="hidden" name="access_key" value="${web3formsAccessKey}"/>`));
  assert.equal(web3formsAccessKey, '2f40a3e9-3780-44bd-94c6-0762a55f64fb');
});

test('the CAPTCHA is rendered explicitly from the shared site key, not from a data attribute', () => {
  assert.equal(hcaptchaSiteKey, '50b2fe65-b00b-4b9e-ad62-3ba471098be2');
  const html = render(<ContactForm />);
  assert.match(html, /<div class="h-captcha"><\/div>/);
  assert.doesNotMatch(html, /data-sitekey/);
});

test('editor previews show a disabled button instead of a live form', () => {
  const html = render(<EditorialPreview page="contact" content={{}} workspace="draft"><ContactForm /></EditorialPreview>);
  assert.equal(html, '<button class="button" type="button" disabled="">Send message</button>');
});
