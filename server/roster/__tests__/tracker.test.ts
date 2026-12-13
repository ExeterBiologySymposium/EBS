import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
const { plan, confirm } = (await vite.ssrLoadModule(
  '/server/roster/tracker.ts',
)) as typeof import('../tracker.js');
const { store } = (await vite.ssrLoadModule('/server/roster/store.ts')) as typeof import('../store.js');
const { migrate } = (await vite.ssrLoadModule('/server/migrations.ts')) as typeof import('../../migrations.js');
const { fromCells } = (await vite.ssrLoadModule('/server/roster/cells.ts')) as typeof import('../cells.js');
await vite.close();

const email = 'ada@example.test';
const url = 'https://docs.google.com/document/d/exampleDocumentId/edit#tab=t.a';
const row = {
  name: 'Ada Test',
  email,
  selected: true,
  affiliation: 'external',
  route: 'individual',
  submitted: '2026-12-10T23:30:00Z',
  application: email,
  mentor: { name: 'Mentor Test', email: 'mentor@example.test', verified: true },
  document: { url, contact: email, folderEditor: true, fileEditor: true, parentVerified: true },
  welcome: {
    event: 'mentor-welcome',
    recipient: email,
    sent: '2026-12-12T12:00:00Z',
    sender: 'user_team',
    verified: true,
  },
};
const capture = {
  workbook: 'book',
  sheet: 10,
  title: 'Non-Exeter',
  capture: 'first',
  at: new Date().toISOString(),
  rows: [row],
};
const target = {
  workbook: 'book',
  sheet: 10,
  instance: 'ins_test',
  database: 'test',
  mode: 'off',
  operator: 'user_team',
};
const account = {
  id: 'user_ada',
  name: row.name,
  verifiedEmails: [email, 'other@example.test'],
  accepted: true,
  link: null,
};
const lookup = async () => account;

test('source boundary and unsafe admissions', async () => {
  const db = new PGlite();
  try {
    const repo = store(async (q, p) => (await db.query<Record<string, unknown>>(q, p)).rows, target.instance);
    await migrate(
      async (q) => (await db.query<Record<string, unknown>>(q)).rows,
      async (q) => {
        await db.exec(q);
      },
      true,
    );
    for (const title of ['Exeter', 'Non-Exeter Profiles']) {
      await assert.rejects(plan({ ...capture, title }, target, 'seed', lookup, repo));
    }
    for (const change of [
      { email: '' },
      { affiliation: 'academy' },
      { submitted: '2026-12-12T05:00:00Z' },
      { route: 'presenter' },
    ]) {
      assert.equal(
        (await plan({ ...capture, rows: [{ ...row, ...change }] }, target, 'seed', lookup, repo)).changes.length,
        0,
      );
    }
    for (const alias of [email, 'other@example.test']) {
      assert.equal(
        (
          await plan(
            { ...capture, rows: [row, { ...row, selected: false, email: alias }] },
            target,
            'seed',
            lookup,
            repo,
          )
        ).changes.length,
        0,
      );
    }
    assert.equal(
      (await plan(capture, target, 'seed', async () => ({ ...account, accepted: false }), repo)).changes.length,
      0,
    );
  } finally {
    await db.close();
  }
});

test('migration, confirmed seed, guarded enrichment, audit and recovery', async () => {
  const db = new PGlite();
  try {
    const query = async (q: string, p: unknown[] = []) => (await db.query<Record<string, unknown>>(q, p)).rows;
    const exec = async (q: string) => {
      await db.exec(q);
    };
    assert.equal((await migrate(query, exec, false)).length, 3);
    assert.equal((await query("select to_regclass('ebs_schema_migrations') as t"))[0].t, null);
    await migrate(query, exec, true);
    assert.deepEqual(await migrate(query, exec, true), []);
    const repo = store(query, target.instance);
    const seed = await plan(capture, target, 'seed', lookup, repo);
    assert.equal(seed.changes.length, 1);
    assert.throws(() => confirm(seed, seed, seed.digest));
    const fresh = await plan({ ...capture, capture: 'second' }, target, 'seed', lookup, repo);
    confirm(seed, fresh, seed.digest);
    assert.throws(() => confirm(seed, fresh, 'wrong'));
    await repo.apply(seed.changes[0], seed.digest);
    await assert.rejects(repo.apply(seed.changes[0], seed.digest));
    assert.equal(await store(query, 'ins_other').get(account.id), null);
    const enrich = () => plan(capture, target, 'enrich', lookup, repo);
    const first = await enrich();
    assert.equal(first.changes[0].patch.research_document_url, url);
    const results = await Promise.allSettled([
      repo.apply(first.changes[0], first.digest),
      repo.apply(first.changes[0], first.digest),
    ]);
    assert.equal(results.filter((x) => x.status === 'fulfilled').length, 1);
    assert.equal((await enrich()).changes.length, 0);
    assert.equal((await query('select * from ebs_participant_events')).length, 2);
    await assert.rejects(query('delete from ebs_participant_events'));
    await assert.rejects(
      query(
        "insert into ebs_participants(instance_id,user_id,email,name,status,route,research_document_url) select instance_id,'user_other',email,name,status,route,split_part(research_document_url,'#',1) from ebs_participants",
      ),
    );
    await query("update ebs_participants set mentor_name='', mentor_email=''");
    assert.equal((await enrich()).changes.length, 0);
    await query("update ebs_participants set status='removed'");
    assert.equal((await plan(capture, target, 'seed', lookup, repo)).changes.length, 0);
    assert.equal((await enrich()).changes.length, 0);
  } finally {
    await db.close();
  }
});

test('sheet cells bind reviewed evidence to the right address and target', async () => {
  const text = (formattedValue: string) => ({ formattedValue });
  const headers = ['Location', 'Reseacher', 'Email', 'Mentor', 'Document Link'].map(text);
  const person = (email: string) => ({ chipRuns: [{ chip: { personProperties: { email } } }] });
  const file = { chipRuns: [{ chip: { richLinkProperties: { uri: url } } }] };
  const data = [text('Exeter Vicinity'), text(row.name), person(email), person(row.mentor.email), file];
  const raw = { ...capture, cells: [headers, data], rows: [row] };
  assert.equal(fromCells(raw).rows[0].document?.url, url);
  assert.throws(() => fromCells({ ...raw, cells: [headers, [...data.slice(0, 4), text('https://other.test/')]] }));
  assert.throws(() => fromCells({ ...raw, cells: [headers.slice().reverse(), data] }));
});

test('conflicting evidence, missing attribution and later edits hold independently', async () => {
  const current = {
    status: 'accepted',
    version: 1,
    imported_version: null,
    email,
    mentor_name: 'Manual',
    mentor_email: 'manual@example.test',
  };
  const repo = {
    conflict: async () => false,
    get: async () => current,
    taken: async () => false,
    apply: async () => {},
  };
  const run = (item: typeof row) => plan({ ...capture, rows: [item] }, target, 'enrich', lookup, repo);
  const result = await run({ ...row, welcome: { ...row.welcome, event: 'registration' } });
  assert.deepEqual(result.changes[0].patch, { research_document_url: url });
  assert.equal(
    (await run({ ...row, document: { ...row.document, contact: 'another@example.test' } })).changes.length,
    0,
  );
  const unsafe = await run({
    ...row,
    document: { ...row.document, url: 'https://docs.google.com/document/d/exampleDocumentId/%2e%2e/other' },
    welcome: { ...row.welcome, sender: '' },
  });
  assert.equal(unsafe.changes.length, 0);
});

test('adopts existing schema, rolls back failed audit and remembers cleared fields across welcome imports', async () => {
  const db = new PGlite();
  const { readFile } = await import('node:fs/promises');
  try {
    const query = async (q: string, p: unknown[] = []) => (await db.query<Record<string, unknown>>(q, p)).rows;
    const exec = async (q: string) => {
      await db.exec(q);
    };
    for (const name of ['organization-pools', 'page-content'])
      await exec(await readFile('scripts/sql/' + name + '.sql', 'utf8'));
    await migrate(query, exec, true);
    const repo = store(query, target.instance);
    const seed = await plan(capture, target, 'seed', lookup, repo);
    await exec("ALTER TABLE ebs_participant_events ADD CONSTRAINT bad_event CHECK (actor <> 'system')");
    await assert.rejects(repo.apply(seed.changes[0], seed.digest));
    assert.equal(await repo.get(account.id), null);
    await exec('ALTER TABLE ebs_participant_events DROP CONSTRAINT bad_event');
    await repo.apply(seed.changes[0], seed.digest);
    const first = await plan(
      { ...capture, rows: [{ ...row, welcome: undefined }] },
      target,
      'enrich',
      lookup,
      repo,
    );
    await repo.apply(first.changes[0], first.digest);
    await exec("UPDATE ebs_participants SET mentor_name='',mentor_email=''");
    const welcome = await plan(capture, target, 'enrich', lookup, repo);
    assert.deepEqual(Object.keys(welcome.changes[0].patch).sort(), ['welcome_sent_at', 'welcome_sent_by']);
    await repo.apply(welcome.changes[0], welcome.digest);
    assert.equal((await plan(capture, target, 'enrich', lookup, repo)).changes.length, 0);
  } finally {
    await db.close();
  }
});

test('a removed record under another account cannot be reseeded through an alias', async () => {
  const db = new PGlite();
  try {
    const query = async (q: string, p: unknown[] = []) => (await db.query<Record<string, unknown>>(q, p)).rows;
    await migrate(
      query,
      async (q) => {
        await db.exec(q);
      },
      true,
    );
    await query(
      "INSERT INTO ebs_participants(instance_id,user_id,email,name,status,route) VALUES ('ins_test','user_old','other@example.test','Ada Test','removed','individual')",
    );
    const seed = await plan(capture, target, 'seed', lookup, store(query, target.instance));
    assert.equal(seed.changes.length, 0);
  } finally {
    await db.close();
  }
});
