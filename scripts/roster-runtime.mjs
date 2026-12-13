import { createServer } from 'vite';
import { resolve } from 'node:path';

export async function run(task) {
  const vite = await createServer({
    root: resolve(import.meta.dirname, '..'),
    configFile: false,
    logLevel: 'silent',
    envDir: false,
    cacheDir: '.vite-cache',
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
  });
  try {
    await task((path) => vite.ssrLoadModule('/server/' + path + '.ts'));
  } catch {
    console.error(
      'Stopped. Check target, Team session, private input and preview. Reconcile any previous writes before retrying.',
    );
    process.exitCode = 1;
  } finally {
    await vite.close();
  }
}

export async function operator(load, options) {
  const { databaseUrl, neonQuery } = await load('database');
  const { authenticateClerk, clerkConfiguration } = await load('clerk-config');
  const { organizationRuntime } = await load('orgs/runtime');
  const env = process.env;
  const connection = databaseUrl();
  const url = new URL(connection);
  const database = url.host + url.pathname;
  if (
    !url.hostname.endsWith('.neon.tech') ||
    database !== env.EBS_TRACKER_DATABASE ||
    !env.EBS_TEAM_SESSION ||
    !env.EBS_ORG_INSTANCE_ID ||
    !['postgres:', 'postgresql:'].includes(url.protocol)
  )
    throw Error();
  const runtime = organizationRuntime();
  const { origins } = clerkConfiguration();
  async function authorize() {
    const id = await authenticateClerk(
      new Request(new URL('/admin.html', origins[0]), {
        headers: { Authorization: 'Bearer ' + env.EBS_TEAM_SESSION, Origin: origins[0] },
      }),
    );
    if (!id || !(await runtime.service.isTeam(id))) throw Error();
    return id;
  }
  const actor = await authorize();
  const instance = runtime.config.instanceId;
  if (options.apply && (options['confirm-instance'] !== instance || options['confirm-database'] !== database))
    throw Error();
  const query = neonQuery(connection);
  const [check] = await query('SELECT current_database() AS db,current_schema() AS schema', []);
  if ('/' + check.db !== url.pathname || check.schema !== 'public') throw Error();
  return { actor, authorize, instance, database, query, runtime, connection };
}
