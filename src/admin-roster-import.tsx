import { useRef, useState } from 'react';

type Batch = { rows: { name: string; email: string; selected: boolean }[] };
type Preview = { digest: string; fields: string[]; holds: string[]; outcome: string; index: number };

export function AdminRosterImport({ onDenied }: { onDenied: () => void }) {
  const [phase, setPhase] = useState('seed');
  const [status, setStatus] = useState('');
  const [results, setResults] = useState<Preview[]>([]);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const source = useRef<HTMLInputElement>(null);
  const refresh = useRef<HTMLInputElement>(null);
  const batch = useRef<Batch | null>(null);
  async function run(apply: boolean) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    let verified = 0;
    try {
      const input = apply ? batch.current : (JSON.parse(await source.current!.files![0].text()) as Batch);
      if (!input) throw Error();
      const fresh = apply ? JSON.parse(await refresh.current!.files![0].text()) : undefined;
      if (!apply) {
        batch.current = input;
        setResults([]);
      }
      const pending = apply
        ? results.filter((r) => r.fields.length > 0)
        : input.rows.flatMap((r, index) => (r.selected ? [{ index, digest: '' }] : []));
      if (!pending.length) throw Error();
      const next: Preview[] = [];
      for (const { index, digest } of pending) {
        setStatus((apply ? 'Applying ' : 'Checking ') + (next.length + 1) + ' of ' + pending.length);
        const res = await fetch('/api/roster-import', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: apply ? 'apply' : 'preview',
            phase,
            index,
            input,
            refresh: fresh,
            digest,
          }),
        });
        if (res.status === 401 || res.status === 403) {
          onDenied();
          return;
        }
        if (!res.ok) throw Error();
        const result = await res.json();
        if (apply && result.outcome !== 'verified') throw Error();
        if (apply) verified++;
        next.push({ ...result, index });
      }
      setResults(apply ? [] : next);
      setStatus(
        apply
          ? verified + ' updates verified.'
          : next.filter((r) => r.fields.length).length + ' proposed updates. Review each row before applying.',
      );
    } catch {
      setResults([]);
      setStatus(
        'Stopped. ' +
          verified +
          ' updates verified. Check files, Team session and server configuration. Reconcile before retrying.',
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Non-Exeter roster import</summary>
      <fieldset disabled={busy}>
        <legend>Reviewed Team batch</legend>
        <label>
          Operation{' '}
          <select
            value={phase}
            onChange={(event) => {
              setPhase(event.target.value);
              setResults([]);
              setStatus('');
            }}
          >
            <option value="seed">Add missing Accepted records</option>
            <option value="enrich">Update existing records</option>
          </select>
        </label>
        <label>
          Reviewed capture{' '}
          <input
            type="file"
            accept=".json"
            ref={source}
            onChange={() => {
              setResults([]);
              setStatus('');
            }}
          />
        </label>
        <button className="button secondary" type="button" onClick={() => void run(false)}>
          Preview roster
        </button>
        {results.length > 0 && (
          <>
            <ul>
              {results.map((r) => (
                <li key={r.index}>
                  {batch.current?.rows[r.index].name} ({batch.current?.rows[r.index].email}) — {r.outcome}{' '}
                  {[...r.fields, ...r.holds].join(', ')}
                </li>
              ))}
            </ul>
            <label>
              Fresh capture <input type="file" accept=".json" ref={refresh} />
            </label>
            <button
              type="button"
              className="button"
              disabled={!results.some((r) => r.fields.length)}
              onClick={() => void run(true)}
            >
              Apply reviewed changes
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{status}</p>
    </details>
  );
}
