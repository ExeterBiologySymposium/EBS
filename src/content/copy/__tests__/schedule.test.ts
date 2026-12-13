import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../../../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let schedule: typeof import('../schedule');
try { schedule = await vite.ssrLoadModule('/src/content/copy/schedule.ts') as typeof schedule; } finally { await vite.close(); }

// Stored schedule content is validated against these defaults, so their values must not drift.
test('the default symposium rows are unchanged', () => {
  assert.deepEqual(schedule.definition.fields.rows.initial, [
    { time: '8:00 – 9:00 AM', event: 'Registration', location: 'Phelps Lobby' },
    { time: '9:00 – 9:10 AM', event: 'Symposium Orientation & Logistics', location: 'Grainger' },
    { time: '9:10 – 9:15 AM', event: 'Faculty Welcome Address', location: 'Grainger' },
    { time: '9:15 – 10:15 AM', event: 'Opening Keynote Presentation', location: 'Grainger' },
    { time: '10:15 AM – 12:15 PM', event: 'Morning Poster Session', location: 'Grainger' },
    { time: '12:15 – 1:15 PM', event: 'Lunch', location: 'Grainger' },
    { time: '1:15 – 2:45 PM', event: 'Afternoon Poster Session', location: 'Grainger' },
    { time: '2:45 – 3:15 PM', event: 'Cleanup / Judging Deliberation', location: 'Grainger' },
    { time: '3:15 – 3:45 PM', event: 'Closing Ceremony', location: 'Grainger' },
  ]);
  for (const row of schedule.definition.fields.rows.initial) assert.deepEqual(Object.keys(row), ['time', 'event', 'location']);
});
