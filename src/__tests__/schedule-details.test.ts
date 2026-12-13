import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ root: resolve(import.meta.dirname, '../..'), configFile: false, cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
let details: typeof import('../schedule-details');
let schedule: typeof import('../content/copy/schedule');
try {
  details = await vite.ssrLoadModule('/src/schedule-details.ts') as typeof details;
  schedule = await vite.ssrLoadModule('/src/content/copy/schedule.ts') as typeof schedule;
} finally { await vite.close(); }

const opening = [
  { time: '9:00 – 9:10 AM', event: 'Symposium Orientation & Logistics', location: 'Grainger' },
  { time: '9:10 – 9:15 AM', event: 'Faculty Welcome Address', location: 'Grainger' },
  { time: '9:15 – 10:15 AM', event: 'Opening Keynote Presentation', location: 'Grainger' },
];

test('the research question deadline has a weekday label and a date-only label', () => {
  assert.deepEqual(details.researchQuestionDeadline, { date: '2026-12-18', label: 'Friday, December 18, 2026', shortLabel: 'December 18, 2026' });
});

test('one set of opening rows feeds both the schedule feed patch and the CMS defaults', () => {
  assert.deepEqual(details.openingRows, opening);
  const rows = schedule.definition.fields.rows;
  assert.equal(rows.type, 'list');
  assert.deepEqual(rows.initial.slice(1, 4), opening);
  assert.deepEqual(rows.initial.map(row => row.event), ['Registration', ...opening.map(row => row.event), 'Morning Poster Session', 'Lunch', 'Afternoon Poster Session', 'Cleanup / Judging Deliberation', 'Closing Ceremony']);
});

test('a feed without a keynote gets the opening rows in place of its opening and aligned session times', () => {
  const feed = [
    { time: '8:00 – 9:00 AM', event: 'Registration', location: 'Phelps Lobby' },
    { time: '9:00 – 10:00 AM', event: 'Opening Remarks', location: 'Forum' },
    { time: '10:00 AM – 12:00 PM', event: 'Morning Poster Session', location: 'Grainger' },
    { time: '12:00 – 1:00 PM', event: 'Lunch', location: 'Grainger' },
    { time: '3:00 – 3:30 PM', event: 'Closing Ceremony', location: 'Grainger' },
  ];
  assert.deepEqual(details.ensureKeynote(feed), [
    feed[0], ...opening,
    { ...feed[2], time: '10:15 AM – 12:15 PM' }, { ...feed[3], time: '12:15 – 1:15 PM' }, { ...feed[4], time: '3:15 – 3:45 PM' },
  ]);
  assert.deepEqual(details.ensureKeynote([feed[2]]), [...opening, { ...feed[2], time: '10:15 AM – 12:15 PM' }]);
  const withKeynote = [{ time: '9:00', event: 'Keynote', location: 'Grainger' }];
  assert.equal(details.ensureKeynote(withKeynote), withKeynote);
});

test('patched rows are copies, so editing one never changes the shared opening rows', () => {
  const [row] = details.ensureKeynote([]);
  row.event = 'Changed';
  assert.equal(details.openingRows[0].event, 'Symposium Orientation & Logistics');
});
