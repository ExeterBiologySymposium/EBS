import { parseArgs } from 'node:util';
import { readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, basename } from 'node:path';
import { operator, run } from './roster-runtime.mjs';

const root = resolve(import.meta.dirname, '..');
async function privatePath(path) {
  const parent = await realpath(dirname(resolve(path)));
  const dir = await stat(parent);
  if (parent === root || parent.startsWith(root + '/') || dir.uid !== process.getuid() || dir.mode & 0o077)
    throw Error();
  return resolve(parent, basename(path));
}
async function read(path) {
  const file = await privatePath(path);
  const info = await stat(file);
  if ((await realpath(file)) !== file || !info.isFile() || info.uid !== process.getuid() || info.mode & 0o077)
    throw Error();
  return JSON.parse(await readFile(file, 'utf8'));
}

await run(async (load) => {
  const str = { type: 'string' };
  const { values: v } = parseArgs({
    options: {
      manifest: str,
      refresh: str,
      report: str,
      phase: str,
      'confirm-instance': str,
      'confirm-database': str,
      'confirm-plan': str,
      apply: { type: 'boolean' },
      'source-only': { type: 'boolean' },
    },
  });
  const { plan, confirm } = await load('roster/tracker');
  const { store } = await load('roster/store');
  const { migrate } = await load('migrations');
  const env = process.env;
  const target = {
    workbook: env.EBS_TRACKER_WORKBOOK,
    sheet: Number(env.EBS_TRACKER_SHEET),
    instance: '',
    database: '',
    mode: env.EBS_ROSTER_MODE ?? 'off',
    operator: '',
  };
  if (
    !v.report ||
    !target.sheet ||
    !v.manifest ||
    (v.apply && (!v.refresh || v['source-only'] || !process.stdin.isTTY))
  )
    throw Error();
  const { fromCells } = await load('roster/cells');
  const input = fromCells(await read(v.manifest));
  const phase = v.phase ?? 'enrich';
  let repo = null;
  let lookup = async () => null;
  let context;
  if (!v['source-only']) {
    context = await operator(load, v);
    const { actor, instance, database, query, runtime } = context;
    Object.assign(target, { operator: actor, instance, database });
    const pending = await migrate(
      query,
      async () => {
        throw Error();
      },
      false,
    );
    if (!pending.length) {
      repo = store(query, instance);
      const { participantFolderLinks } = await load('clerk');
      lookup = async (email) => {
        let user;
        try {
          user = await runtime.gateway.findUser(email);
        } catch (error) {
          if (error.state === 'ambiguous-account') return null;
          throw error;
        }
        if (!user) return null;
        const accepted = target.mode === 'on' || (await runtime.service.membership(user.id)) === 'accepted';
        return {
          ...user,
          accepted,
          link: accepted && target.mode !== 'on' ? await participantFolderLinks.get(user.id) : null,
        };
      };
    }
  }
  const preview = await plan(input, target, phase, lookup, repo);
  const counts = Object.fromEntries(
    ['changed', 'unchanged', 'candidate', 'held'].map((k) => [
      k,
      preview.report.filter((r) => r.outcome === k).length,
    ]),
  );
  await writeFile(await privatePath(v.report), JSON.stringify({ target, phase, ...preview }, null, 2), {
    flag: 'wx',
    mode: 0o600,
  });
  console.log(
    JSON.stringify({
      sourceOnly: !repo,
      counts,
      partialHolds: preview.report.filter((r) => r.outcome === 'changed' && r.holds.length).length,
      digest: preview.digest,
    }),
  );
  if (!v.apply) return;
  if (!repo || !context) throw Error();
  const refreshed = fromCells(await read(v.refresh));
  const current = await plan(refreshed, target, phase, lookup, repo);
  confirm(preview, current, v['confirm-plan']);
  let applied = 0;
  try {
    for (const change of current.changes) {
      if (Date.now() - current.time > 300000 || (await context.authorize()) !== target.operator) throw Error();
      const row = current.report.find((r) => r.user === change.user);
      const account = await lookup(row.email);
      if (
        !account?.accepted ||
        account.id !== change.user ||
        !account.verifiedEmails.includes(row.email) ||
        account.name.trim().toLowerCase() !== row.name.trim().toLowerCase() ||
        account.link !== row.link ||
        (await repo.conflict(account.id, account.verifiedEmails))
      )
        throw Error();
      await repo.apply(change, current.digest);
      applied++;
    }
  } finally {
    console.log(JSON.stringify({ verified: applied }));
  }
  const remaining = await plan(refreshed, target, phase, lookup, repo);
  console.log(JSON.stringify({ remaining: remaining.changes.length }));
  if (remaining.changes.length) throw Error();
});
