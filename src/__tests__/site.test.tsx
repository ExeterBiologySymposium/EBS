// Run by scripts/tsx-tests.test.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { App, ArrowLink } from '../site';
import { AuthContext, initialAuth } from '../auth';

test('the app shell renders the page inside the site header and footer', () => {
  const html = renderToStaticMarkup(<App page="faq.html" />);
  assert.match(html, /<header/);
  assert.match(html, /<footer/);
  assert.match(html, /id="main"|<main/);
});

test('no stylesheet or script reads a data-theme attribute, so the shell does not set one', () => {
  const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const site = readFileSync(new URL('../site.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(styles, /data-theme/);
  assert.doesNotMatch(site, /dataset\.theme/);
});

test('ArrowLink keeps the screen-reader suffix when it rewrites a gated link', () => {
  const render = (status: 'signed-in' | 'signed-out') => renderToStaticMarkup(
    <AuthContext.Provider value={{ ...initialAuth, status, access: null }}>
      <ArrowLink href="datasets.html" srSuffix=" about the dataset library">Learn more</ArrowLink>
    </AuthContext.Provider>);
  assert.match(render('signed-out'), /href="register.html"><span>Request resource access<span class="sr-only"> about the dataset library<\/span><\/span>/);
  assert.match(render('signed-in'), /href="account.html"><span>Account<span class="sr-only"> about the dataset library<\/span><\/span>/);
});
