import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
const { teamImport } = (await vite.ssrLoadModule(
  '/server/roster/team-import.ts',
)) as typeof import('../team-import.js');
await vite.close();
const origin = 'https://test.example';
function request(source = origin) {
  return new Request(origin + '/api/roster-import', {
    method: 'POST',
    headers: { origin: source, 'content-type': 'application/json' },
    body: '{"action":"preview"}',
  });
}
test('hosted import uses the authenticated Team session and rejects forged callers before lookup', async () => {
  let actor: string | null = null;
  const run = (r: Request, user: string | null, team: boolean) =>
    teamImport(
      r,
      async () => user,
      async () => team,
      async (id) => {
        actor = id;
        return { ok: true };
      },
    );
  assert.equal((await run(request('https://other.example'), 'user_staff', true)).status, 403);
  assert.equal((await run(request(), null, true)).status, 401);
  assert.equal((await run(request(), 'user_student', false)).status, 403);
  assert.equal(actor, null);
  const result = await run(request(), 'user_staff', true);
  assert.equal(result.status, 200);
  assert.match(result.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(actor, 'user_staff');
});

test('only the pinned capture can run, and only for one selected account', async () => {
  const { createHash } = await import('node:crypto');
  const { selectRow } = await importModule();
  const input = { title: 'Non-Exeter', rows: [{ selected: true }, { selected: false }, { selected: true }] };
  const pin = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  assert.throws(() => selectRow(input, 1, pin));
  assert.throws(() => selectRow(input, 0, 'wrong'));
  assert.throws(() => selectRow({ ...input, title: 'Exeter' }, 0, pin));
  assert.deepEqual(
    selectRow(input, 2, pin).rows.map((r) => r.selected),
    [false, false, true],
  );
});
async function importModule() {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    return (await server.ssrLoadModule('/server/roster/team-import.ts')) as typeof import('../team-import.js');
  } finally {
    await server.close();
  }
}

test('a fresh capture must preserve the pinned workbook, cells and all reviewed evidence',async()=>{
  const {createHash}=await import('node:crypto');
  const {selectRow}=await importModule();
  const input={title:'Non-Exeter',rows:[{selected:true}],workbook:'pinned'};
  const pin=createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const fresh={...input,capture:'new-read',at:new Date().toISOString()};
  assert.equal(selectRow(fresh,0,pin).rows.length,1);
  assert.throws(()=>selectRow({...fresh,workbook:'other'},0,pin));
});
