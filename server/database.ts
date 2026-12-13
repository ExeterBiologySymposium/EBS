import { neon } from '@neondatabase/serverless';

export type Query = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>;

/** The private Neon database. EBS_DRIVE_DATABASE_URL is the older name and is still read. */
export function databaseUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  return env.EBS_ORG_DATABASE_URL || env.EBS_DRIVE_DATABASE_URL;
}

/** Parameterized Neon queries, each abandoned after 10 seconds. */
export function neonQuery(connection: string): Query {
  const sql = neon(connection);
  return (text, params) => sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(10000) } });
}
