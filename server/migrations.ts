import { readFile } from 'node:fs/promises';
import type { Query } from './database.js';

// Reuse the original SQL rather than maintaining two copies.
const files = [
  ['001_organization_pools', 'organization-pools.sql'],
  ['002_page_content', 'page-content.sql'],
  ['003_participant_roster', 'migrations/003_participant_roster.sql'],
];

export async function migrate(query: Query, exec: (sql: string) => Promise<void>, apply: boolean) {
  const [schema] = await query("SELECT to_regclass('public.ebs_schema_migrations') AS history", []);
  const done = schema.history
    ? (await query('SELECT id FROM public.ebs_schema_migrations ORDER BY id', [])).map((r) => r.id)
    : [];
  if (done.some((id, i) => id !== files[i]?.[0])) throw Error('Unknown migration history');
  const pending = files.slice(done.length);
  if (apply && pending.length) {
    const statements = [
      'BEGIN',
      'SET LOCAL search_path TO public',
      'CREATE TABLE IF NOT EXISTS ebs_schema_migrations(id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
      'REVOKE ALL ON ebs_schema_migrations FROM PUBLIC',
    ];
    for (const [id, file] of pending) {
      const sql = await readFile(new URL('../scripts/sql/' + file, import.meta.url), 'utf8');
      statements.push(
        sql.replace(/^(BEGIN|COMMIT);\s*$/gm, ''),
        "INSERT INTO ebs_schema_migrations(id) VALUES ('" + id + "')",
      );
    }
    await exec([...statements, 'COMMIT'].join(';\n'));
  }
  return pending.map(([id]) => id);
}
