// Run by scripts/tsx-tests.test.mjs. Feed loading (with its 15 s timeout) runs in an effect and needs a DOM.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import Schedule from '../schedule';

test('the schedule shows the registration deadline, research checkpoints and the built-in day plan', () => {
  const html = renderToStaticMarkup(<Schedule />);
  assert.match(html, /<time class="timeline__date" dateTime="2026-12-11">December 11, 2026<\/time>/);
  assert.match(html, /Applications close at midnight Eastern at the end of December 11\./);
  assert.match(html, /Friday, December 18, 2026[\s\S]*March 12, 2027[\s\S]*April 9, 2027/);
  assert.match(html, /<td>9:15 – 10:15 AM<\/td><td>Opening Keynote Presentation<\/td><td>Grainger<\/td>/);
});
