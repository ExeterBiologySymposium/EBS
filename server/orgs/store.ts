import { randomUUID } from 'node:crypto';
import { neonQuery, type Query } from '../database.js';
import { OrganizationProblem, type Operation, type OrganizationStore, type Pool } from './types.js';

const destinations = ['pending', 'accepted'] as const;
const poolStates = ['creating', 'ready', 'needs-review', 'failed'] as const;
const operationKinds = ['member', 'invitation'] as const;
const phases = ['planned', 'submitted', 'needs-review', 'complete'] as const;
const oneOf = <T extends string>(options: readonly T[], value: unknown): value is T => options.includes(value as T);
const optionalString = (value: unknown) => value === undefined || typeof value === 'string';

/** A registry row as a pool. The SQL CHECKs guarantee the shape; anything else is refused. */
function poolRow(row: Record<string, unknown>): Pool {
  const { kind, state } = row;
  if (!oneOf(destinations, kind) || !oneOf(poolStates, state) || typeof row.operation_id !== 'string'
    || (row.organization_id !== null && typeof row.organization_id !== 'string')) throw new Error('Unexpected organization registry row.');
  return { kind, ordinal: Number(row.ordinal), operationId: row.operation_id, organizationId: row.organization_id, state };
}
function isOperation(body: unknown): body is Operation {
  if (!body || typeof body !== 'object') return false;
  const value: Partial<Record<keyof Operation, unknown>> = body;
  return typeof value.id === 'string' && oneOf(operationKinds, value.kind) && oneOf(destinations, value.destination) && oneOf(phases, value.phase)
    && (value.organizationId === null || typeof value.organizationId === 'string') && optionalString(value.userId) && optionalString(value.email);
}
/** The stored operation journal entry, returned as stored once its shape is confirmed. */
function operationBody(body: unknown): Operation {
  if (!isOperation(body)) throw new Error('Unexpected organization operation body.');
  return body;
}

export function createOrganizationStore(query: Query, instanceId: string): OrganizationStore {
  const run = (text: string, params: unknown[] = []) => query(text, [instanceId, ...params]);
  async function mutation(text: string, params: unknown[], token: string) {
    // Every mutation is fenced in the same SQL statement, even after a worker's lease expires.
    const condition = `EXISTS (SELECT 1 FROM ebs_org_allocator_leases WHERE instance_id=$1 AND token=$${params.length + 2}::uuid AND expires_at>now())`;
    if (!(await run(text.replace('/* lease */', condition), [...params, token])).length) throw new OrganizationProblem('processing', 202);
  }
  const store: OrganizationStore = {
    async list() {
      const rows = await run('SELECT * FROM ebs_org_registry WHERE instance_id=$1 ORDER BY kind,ordinal');
      return rows.map(poolRow);
    },
    async acquire() {
      const token = randomUUID();
      const rows = await run("INSERT INTO ebs_org_allocator_leases (instance_id,token,expires_at) VALUES ($1,$2::uuid,now()+interval '120 seconds') ON CONFLICT (instance_id) DO UPDATE SET token=EXCLUDED.token,expires_at=EXCLUDED.expires_at WHERE ebs_org_allocator_leases.expires_at<now() RETURNING token", [token]);
      return rows.length ? token : null;
    },
    async fence(token) {
      if (!(await run("UPDATE ebs_org_allocator_leases SET expires_at=now()+interval '120 seconds' WHERE instance_id=$1 AND token=$2::uuid AND expires_at>now() RETURNING token", [token])).length) throw new OrganizationProblem('processing', 202);
    },
    async release(token) { await run("UPDATE ebs_org_allocator_leases SET expires_at=now()-interval '1 second' WHERE instance_id=$1 AND token=$2::uuid", [token]); },
    async savePool(row, token) {
      await mutation(`INSERT INTO ebs_org_registry (instance_id,kind,ordinal,operation_id,organization_id,state)
        SELECT $1,$2,$3,$4,$5,$6 WHERE /* lease */
        ON CONFLICT (instance_id,kind,ordinal) DO UPDATE SET organization_id=EXCLUDED.organization_id,state=EXCLUDED.state,updated_at=now()
        WHERE ebs_org_registry.operation_id=EXCLUDED.operation_id
        AND (ebs_org_registry.organization_id IS NULL OR ebs_org_registry.organization_id=EXCLUDED.organization_id)
        AND (ebs_org_registry.state<>'ready' OR EXCLUDED.state='ready') RETURNING operation_id`, [row.kind, row.ordinal, row.operationId, row.organizationId, row.state], token);
    },
    async getOperation(key) {
      const [row] = await run('SELECT body FROM ebs_org_operations WHERE instance_id=$1 AND subject_key=$2', [key]);
      return row ? operationBody(row.body) : null;
    },
    async saveOperation(key, operation, token) {
      await mutation(`INSERT INTO ebs_org_operations (instance_id,subject_key,operation_id,body)
        SELECT $1,$2,$3,$4::jsonb WHERE /* lease */
        ON CONFLICT (instance_id,subject_key) DO UPDATE SET operation_id=EXCLUDED.operation_id,body=EXCLUDED.body,updated_at=now() RETURNING operation_id`, [key, operation.id, JSON.stringify(operation)], token);
    },
    async seed(rows, token) { for (const row of rows) await store.savePool(row, token); },
  };
  return store;
}
export function neonOrganizationStore(connection: string, instanceId: string): OrganizationStore {
  return createOrganizationStore(neonQuery(connection), instanceId);
}
