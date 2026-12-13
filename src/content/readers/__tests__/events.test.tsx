// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { definition } from '../../copy/events';
import { initialFields } from '../../fields';
import { EditorialDefaults } from '../../page-copy';
import EventsPage from '../events';

const html = renderToStaticMarkup(<EditorialDefaults page="events" content={initialFields(definition)}><EventsPage /></EditorialDefaults>);

test('the events page lists the talk details and keeps spaces around its inline links', () => {
  assert.equal(html.match(/<h1>/g)?.length, 1);
  assert.match(html, /<dl class="event-details"><div><dt>[^<]+<\/dt><dd><time dateTime="[^"]+">[^<]+<\/time><\/dd><\/div>/);
  assert.match(html, /<p class="small">[^<]*\S <a href="[^"]+">[^<]+<\/a>\.<\/p>/);
  assert.match(html, /<figcaption>[^<]*\S <a [^>]*target="_blank"[^>]*>[^<]+<span class="sr-only"> \(opens in a new tab\)<\/span><\/a><\/figcaption>/);
});

test('the event poster links to the protected asset in a new tab', () => {
  assert.match(html, /<a href="[^"]*kate-adamala[^"]*" target="_blank" rel="noopener noreferrer" aria-label="View the Kate Adamala event poster in a new tab"><img /);
  assert.equal(html.match(/\(opens in a new tab\)/g)?.length, 3);
});
