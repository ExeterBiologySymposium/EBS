import type { Query } from '../database.js';

export type Patch = Record<string, string>;
export type Change = { user: string; version: number; patch: Patch };
const fields = ['mentor_name', 'mentor_email', 'research_document_url', 'welcome_sent_at', 'welcome_sent_by'];
const seedFields = ['email', 'name', 'route', 'status'];

export function store(query: Query, instance: string) {
  async function get(user: string) {
    const [row] = await query(
      `SELECT p.*,
      (SELECT jsonb_object_agg(key,value ORDER BY e.id) FROM ebs_participant_events e,
       LATERAL jsonb_each(e.after) WHERE e.instance_id=p.instance_id AND e.subject=p.user_id
       AND e.action='tracker-enrich') AS baseline,
      (SELECT jsonb_object_agg(key,e.row_version ORDER BY e.id) FROM ebs_participant_events e,
       LATERAL jsonb_each(e.after) WHERE e.instance_id=p.instance_id AND e.subject=p.user_id
       AND e.action='tracker-enrich') AS field_versions
      FROM ebs_participants p WHERE instance_id=$1 AND user_id=$2`,
      [instance, user],
    );
    return row ?? null;
  }

  async function conflict(user: string, emails: string[]) {
    return (
      (
        await query(
          'SELECT 1 FROM ebs_participants WHERE instance_id=$1 AND user_id<>$2 AND lower(email)=ANY($3::text[]) LIMIT 1',
          [instance, user, emails],
        )
      ).length > 0
    );
  }

  async function taken(user: string, url: string) {
    return (
      (
        await query(
          'SELECT 1 FROM ebs_participants WHERE instance_id=$1 AND user_id<>$2 AND ebs_doc_id(research_document_url)=ebs_doc_id($3)',
          [instance, user, url],
        )
      ).length > 0
    );
  }

  async function apply({ user, version, patch }: Change, run: string) {
    const keys = Object.keys(patch);
    const seed = version === 0;
    const allowed = seed ? seedFields : fields;
    if (
      !keys.length ||
      keys.some((k) => !allowed.includes(k) || !patch[k]) ||
      (seed &&
        (keys.length !== 4 || patch.status !== 'accepted' || !['individual', 'school'].includes(patch.route))) ||
      !!patch.mentor_name !== !!patch.mentor_email ||
      !!patch.welcome_sent_at !== !!patch.welcome_sent_by
    )
      throw Error('Invalid patch');
    const values = keys.map((_, i) => '$' + (i + 5));
    // Only allowlisted column names are interpolated. The version trigger covers all writers.
    const mutation = seed
      ? `INSERT INTO ebs_participants(instance_id,user_id,${keys.join(',')})
         SELECT $1,$2,${values.join(',')} WHERE $3::int=0 ON CONFLICT DO NOTHING RETURNING *,null::jsonb AS prior`
      : `UPDATE ebs_participants p SET ${keys.map((k, i) => k + '=' + values[i]).join(',')}
         FROM (SELECT instance_id AS inst,user_id AS uid,version AS ver,
           jsonb_build_object(${keys.map((k) => "'" + k + "'," + k).join(',')}) AS prior
           FROM ebs_participants WHERE instance_id=$1 AND user_id=$2 AND version=$3) old
         WHERE p.instance_id=old.inst AND p.user_id=old.uid AND p.version=old.ver AND p.status='accepted'
         ${patch.welcome_sent_at ? 'AND p.welcome_sent_at IS NULL AND p.welcome_sent_by IS NULL' : ''}
         RETURNING p.*,old.prior`;
    const [event] = await query(
      `WITH changed AS (${mutation})
      INSERT INTO ebs_participant_events(instance_id,subject,actor,action,before,after,run_ref,row_version)
      SELECT instance_id,user_id,'system','tracker-${seed ? 'seed' : 'enrich'}',prior,
      jsonb_build_object(${keys.map((k) => "'" + k + "'," + k).join(',')}),$4,version FROM changed RETURNING id`,
      [instance, user, version, run, ...keys.map((k) => patch[k])],
    );
    if (!event) throw Error('Stale row');
    const [verified] = await query(
      `SELECT 1 FROM ebs_participants p JOIN ebs_participant_events e
      ON p.instance_id=e.instance_id AND p.user_id=e.subject AND p.version=e.row_version
      WHERE e.id=$1 AND p.instance_id=$2 AND p.user_id=$3 AND e.run_ref=$4 AND to_jsonb(p) @> e.after`,
      [event.id, instance, user, run],
    );
    if (!verified) throw Error('Readback failed');
  }
  return { get, taken, apply, conflict };
}
