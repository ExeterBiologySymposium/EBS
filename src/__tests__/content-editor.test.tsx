// Run by scripts/tsx-tests.test.mjs. Server rendering runs no effects, so this covers the editor's first
// paint; its request error handling (401/403 closes the workspace through onDenied) needs a DOM to exercise.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import ContentEditor from '../content-editor';

test('the editor opens with the page picker and a loading state before any request resolves', () => {
  let denied = 0;
  const html = renderToStaticMarkup(<ContentEditor onDenied={() => { denied++; }} />);
  assert.match(html, /<h2 id="content-editor-title">Website content<\/h2>/);
  assert.match(html, /<select id="content-page-select"/);
  assert.match(html, /role="status" class="content-loading">Loading /);
  for (const retired of ['resources', 'python', 'rstudio', 'opensource']) assert.doesNotMatch(html, new RegExp(`<option value="${retired}"`), retired);
  assert.equal(denied, 0);
});
