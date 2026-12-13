import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let urls: typeof import('../urls');
try { urls = await vite.ssrLoadModule('/src/content/urls.ts') as typeof urls; } finally { await vite.close(); }

test('the fixed form links are valid Google Form links', () => {
  assert.equal(urls.presenterForm, 'https://forms.gle/TUim3zpv2AwUpLx87');
  for (const form of [urls.presenterForm, urls.shortStudentApplicationForm, urls.studentApplicationForm]) assert.equal(urls.urlProblem(form, 'google-form'), null, form);
});
