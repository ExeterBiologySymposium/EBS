// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import Team from '../team';

test('portraits are announced once, by the image alt text, not by a wrapper role', () => {
  const html = renderToStaticMarkup(<Team />);
  assert.doesNotMatch(html, /role="img"/);
  assert.doesNotMatch(html, /aria-label="Photo of Luke Wang"/);
  assert.match(html, /<div class="portrait"><img alt="[^"]+"[^>]*luke-wang/);
});
