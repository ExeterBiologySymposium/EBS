import assert from 'node:assert/strict';
import { test } from 'node:test';

// Loaded by URL so Node's type stripping runs the TypeScript source directly.
const database: typeof import('../database.js') = await import(new URL('../database.ts', import.meta.url).href);

test('databaseUrl prefers EBS_ORG_DATABASE_URL and still reads the older Drive name', () => {
  assert.equal(database.databaseUrl({ EBS_ORG_DATABASE_URL: 'postgres://org', EBS_DRIVE_DATABASE_URL: 'postgres://drive' }), 'postgres://org');
  assert.equal(database.databaseUrl({ EBS_ORG_DATABASE_URL: '', EBS_DRIVE_DATABASE_URL: 'postgres://drive' }), 'postgres://drive');
  assert.equal(database.databaseUrl({}), undefined);
});

test('neonQuery builds a query function without connecting', () => {
  assert.equal(typeof database.neonQuery('postgresql://user:password@db.example.test/neondb'), 'function');
});
