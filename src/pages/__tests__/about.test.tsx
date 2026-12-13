// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToString } from 'react-dom/server';
import About from '../about';

test('the checkpoints step leads with the research question deadline in one text run', () => {
  assert.match(renderToString(<About />), /<p>Finalize your research question by December 18, 2026\. <!-- -->Submit your project idea and plan on December 18, 2026;/);
});
