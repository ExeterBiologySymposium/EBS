import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let details: typeof import('../schedule-details');
let status: typeof import('../registration-status');
try {
  details = await vite.ssrLoadModule('/src/schedule-details.ts') as typeof details;
  status = await vite.ssrLoadModule('/src/registration-status.ts') as typeof status;
} finally { await vite.close(); }

test('the registration gate is derived from the published deadline and closes at midnight Eastern', () => {
  assert.equal(details.studentRegistrationDeadline.closesAt, '2026-12-12T05:00:00Z');
  assert.equal(status.individualRegistrationDeadline, Date.parse(details.studentRegistrationDeadline.closesAt));
  assert.equal(status.individualRegistrationStatus(Date.parse('2026-12-12T04:59:59Z')), 'open');
  assert.equal(status.individualRegistrationStatus(Date.parse('2026-12-12T05:00:00Z')), 'closed');
});
