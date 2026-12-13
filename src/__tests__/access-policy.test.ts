import assert from 'node:assert/strict';
import { test } from 'node:test';

// Loaded by URL so Node's type stripping runs the TypeScript source directly.
const policy: typeof import('../access-policy.js') = await import(new URL('../access-policy.ts', import.meta.url).href);

test('protectedPageName names the member page for every encoded or suffixed form of its path', () => {
  for (const path of ['/datasets.html', '/DATASETS.html', '/%64atasets.html', '/datasets', '/datasets/', '/datasets.html;x', '//datasets.html', '/datasets.csv']) {
    assert.equal(policy.protectedPageName(path), 'datasets', path);
  }
  assert.equal(policy.protectedPageName('/events.html?preview=1'), 'events');
  // Retired reader pages stay protected so stored links to them still redirect.
  for (const page of ['resources', 'datascience', 'python', 'rstudio', 'opensource']) assert.equal(policy.protectedPageName(`/${page}.html`), page);
  for (const path of ['/', '/index.html', '/datasetsx.html', '/protected-assets/events/poster.png', '/guides/a.pdf', '/account.html']) {
    assert.equal(policy.protectedPageName(path), null, path);
  }
});

test('isProtectedPath covers member pages, protected assets and guides', () => {
  for (const path of ['/datasets.html', '/events', '/python.html', '/protected-assets/x.png', '/guides/', '/enzyme_activity.csv']) assert.ok(policy.isProtectedPath(path), path);
  for (const path of ['/', '/schedule.html', '/datasetsx.html', '/register.html']) assert.equal(policy.isProtectedPath(path), false, path);
});
