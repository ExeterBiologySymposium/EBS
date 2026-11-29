import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configLoader: 'runner', cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
const { previewDocumentImport } = await vite.ssrLoadModule('/src/research-document-import.ts').finally(() => vite.close());
const roster = [
  { userId: 'user_ana', name: 'Ana Șerban', identifier: 'ana@example.test' },
  { userId: 'user_sam1', name: 'Sam Patel', identifier: 'sam1@example.test' },
  { userId: 'user_sam2', name: 'Sam Patel', identifier: 'sam2@example.test' },
];
const url = 'https://docs.google.com/document/d/example/edit?tab=t.test&usp=drive_web#heading=h.test';

test('matches headerless Markdown and spreadsheet rows while preserving full links', () => {
  const rows = previewDocumentImport([
    `| **ANA ȘERBAN&#x20;** | [Ana Research Document](${url.replace('&', '\\&')}) |`,
    '| --- | --- |',
    `sam1@example.test\t${url}`,
  ].join('\n'), roster);
  assert.deepEqual(rows.map(row => [row.status, row.account?.userId, row.url]), [
    ['ready', 'user_ana', url], ['ready', 'user_sam1', url],
  ]);
});

test('reports ambiguous, unmatched, missing, invalid and malformed rows', () => {
  const rows = previewDocumentImport(`| Name or email | Research document URL |
| --- | --- |
| Sam Patel | ${url} |
| Pat Doe | ${url} |
| **Alex Lee** | n/a |
| Ana Șerban | javascript:alert(1) |
not a table row`, roster);
  assert.deepEqual(rows.map(row => row.status), ['ambiguous', 'unmatched', 'missing', 'invalid', 'malformed']);
  assert.deepEqual(rows.map(row => row.line), [3, 4, 5, 6, 7]);
});

test('rejects duplicate destinations even when one account was specified by email', () => {
  const rows = previewDocumentImport(`Ana Șerban\t${url}\nana@example.test\t${url}/other\nsam2@example.test\t${url}`, roster);
  assert.deepEqual(rows.map(row => row.status), ['duplicate', 'duplicate', 'ready']);
});

test('matches full identities only and treats repeated roster entries as one account', () => {
  const rows = previewDocumentImport(`Ana\t${url}\nANA@EXAMPLE.TEST\t${url}`, [...roster, roster[0]]);
  assert.deepEqual(rows.map(row => [row.status, row.account?.userId]), [
    ['unmatched', undefined], ['ready', 'user_ana'],
  ]);
});
