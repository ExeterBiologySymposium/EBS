import { authenticateClerk } from '../server/clerk-config.js';
import { participantFolderLinks } from '../server/clerk.js';
import { organizationRuntime } from '../server/orgs/runtime.js';
import { OrganizationProblem } from '../server/orgs/types.js';
import { databaseUrl, neonQuery } from '../server/database.js';
import { fromCells } from '../server/roster/cells.js';
import { plan, confirm } from '../server/roster/tracker.js';
import { store } from '../server/roster/store.js';
import { selectRow, teamImport } from '../server/roster/team-import.js';

export const maxDuration = 60;
type Input = Parameters<typeof fromCells>[0];

export default {
  async fetch(request: Request) {
    return teamImport(
      request,
      authenticateClerk,
      (id) => organizationRuntime().service.isTeam(id),
      async (actor, body) => {
        const { service, gateway, config } = organizationRuntime();
        const { action, index, phase } = body;
        const env = process.env;
        const db = databaseUrl();
        if (
          !db ||
          env.VERCEL_ENV !== 'production' ||
          !env.EBS_TRACKER_BATCH_HASH ||
          !env.EBS_TRACKER_WORKBOOK ||
          !env.EBS_TRACKER_SHEET ||
          typeof index !== 'number' ||
          (phase !== 'seed' && phase !== 'enrich') ||
          (action !== 'preview' && action !== 'apply')
        )
          throw Error();
        const url = new URL(db);
        if (!url.hostname.endsWith('.neon.tech') || url.host + url.pathname !== env.EBS_TRACKER_DATABASE)
          throw Error();
        const target = {
          operator: actor,
          instance: config.instanceId,
          database: env.EBS_TRACKER_DATABASE,
          workbook: env.EBS_TRACKER_WORKBOOK,
          sheet: Number(env.EBS_TRACKER_SHEET),
          mode: env.EBS_ROSTER_MODE ?? 'off',
        };
        const query = neonQuery(db);
        const [check] = await query(
          "SELECT current_database() AS db,current_schema() AS schema,exists(select 1 from public.ebs_schema_migrations where id='003_participant_roster') as ready",
          [],
        );
        if (!check.ready || check.schema !== 'public' || '/' + check.db !== url.pathname) throw Error();
        const repo = store(query, config.instanceId);
        async function lookup(email: string) {
          let user;
          try {
            user = await gateway.findUser(email);
          } catch (error) {
            if (error instanceof OrganizationProblem && error.state === 'ambiguous-account') return null;
            throw error;
          }
          if (!user) return null;
          const accepted = target.mode === 'on' || (await service.membership(user.id)) === 'accepted';
          return {
            ...user,
            accepted,
            link: accepted && target.mode !== 'on' ? await participantFolderLinks.get(user.id) : null,
          };
        }
        const capture = fromCells(selectRow(body.input as Input, index, env.EBS_TRACKER_BATCH_HASH));
        const preview = await plan(capture, target, phase, lookup, repo);
        const summary = {
          digest: preview.digest,
          holds: preview.report[0].holds,
          outcome: preview.report[0].outcome,
          fields: Object.keys(preview.changes[0]?.patch ?? {}),
        };
        if (action === 'preview') return summary;
        if (typeof body.digest !== 'string' || preview.changes.length !== 1)
          throw Error();
        const refresh = fromCells(selectRow(body.refresh as Input, index, env.EBS_TRACKER_BATCH_HASH));
        const current = await plan(refresh, target, phase, lookup, repo);
        confirm(preview, current, body.digest);
        if (!(await service.isTeam(actor))) throw Error();
        await repo.apply(current.changes[0], current.digest);
        const verified = await plan(refresh, target, phase, lookup, repo);
        if (verified.changes.length) throw Error();
        return { ...summary, outcome: 'verified' };
      },
    );
  },
};
