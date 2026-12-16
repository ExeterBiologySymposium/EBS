import { createHash } from 'node:crypto';
import { isJsonRequest, isSameOrigin, privateJson, readJsonBody } from '../http.js';

// Use the same production session and live Team check as the participant admin.
// Never accept an operator, bearer secret or database target from an import file.
export async function teamImport(
  request: Request,
  authenticate: (request: Request) => Promise<string | null>,
  isTeam: (id: string) => Promise<boolean>,
  execute: (actor: string, body: Record<string, unknown>) => Promise<object>,
) {
  if (request.method !== 'POST') return privateJson(405, { state: 'method-not-allowed' }, { Allow: 'POST' });
  if (!isSameOrigin(request)) return privateJson(403, { state: 'forbidden' });
  if (!isJsonRequest(request)) return privateJson(415, { state: 'invalid-request' });
  try {
    const actor = await authenticate(request);
    if (!actor) return privateJson(401, { state: 'signed-out' });
    if (!(await isTeam(actor))) return privateJson(403, { state: 'forbidden' });
    const body = await readJsonBody(request, 1024 * 1024, () => new Error('invalid')).catch(() => null);
    if (!body) return privateJson(400, { state: 'invalid-request' });
    return privateJson(200, await execute(actor, body));
  } catch {
    return privateJson(503, { state: 'unavailable' });
  }
}


// A deployment-scoped allowlist prevents arbitrary uploads from manufacturing
// application evidence. Keep other rows for duplicate and alias checks.
export function selectRow<T extends { title: string; rows: { selected: boolean }[] }>(
  input: T,
  index: number,
  pin: string,
) {
  if (
    input.title !== 'Non-Exeter' ||
    !Number.isSafeInteger(index) ||
    input.rows[index]?.selected !== true ||
    createHash('sha256').update(JSON.stringify(Object.fromEntries(Object.entries(input).filter(([key])=>key!=='at'&&key!=='capture')))).digest('hex') !== pin
  )
    throw Error('Unreviewed input');
  return { ...input, rows: input.rows.map((row, i) => ({ ...row, selected: i === index })) };
}
