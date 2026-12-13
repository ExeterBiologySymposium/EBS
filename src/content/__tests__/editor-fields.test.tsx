// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ErrorSummary } from '../editor-fields';

const issues = (count: number) => Array.from({ length: count }, (_, index) => ({ path: `field${index}`, message: `Problem ${index}` }));

test('the error summary lists up to 20 problems and says how many more there are', () => {
  const html = renderToStaticMarkup(<ErrorSummary template="fields" issues={issues(23)} />);
  assert.match(html, /Fix these 23 problems before saving/);
  assert.equal(html.match(/<li>/g)?.length, 20);
  assert.match(html, /…and 3 more/);
});

test('the error summary adds no overflow line when every problem is listed', () => {
  const html = renderToStaticMarkup(<ErrorSummary template="fields" issues={issues(20)} />);
  assert.equal(html.match(/<li>/g)?.length, 20);
  assert.doesNotMatch(html, /more<\/p>/);
});
