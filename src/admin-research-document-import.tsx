import { useEffect, useRef, useState, type FormEvent } from 'react';
import { adminMessage, adminRequest, lostTeamAccess } from './admin-api';
import { previewDocumentImport, type ImportAccount, type ImportMatch, type ImportRow } from './research-document-import';
import type { Page } from '../server/orgs/types';

type SaveResult = { state: 'saved' } | { state: 'failed'; message: string };
const rowNotes = {
  malformed: 'Use two columns: name or email, then URL.',
  missing: 'No link supplied',
  invalid: 'Invalid URL',
  unmatched: 'No Accepted account matched. Try the account email.',
  ambiguous: 'More than one account matched. Use the account email.',
  duplicate: 'Multiple links target this account. Keep one row.',
} as const;

async function acceptedAccounts(signal: AbortSignal) {
  const accounts: ImportAccount[] = [];
  const cursors = new Set<string>();
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ action: 'members', group: 'accepted' });
    if (cursor) query.set('cursor', cursor);
    const page: Page<ImportAccount> = await adminRequest(query.toString(), { signal });
    accounts.push(...page.data);
    cursor = page.nextCursor;
    if (cursor && cursors.has(cursor)) throw new Error('Repeated roster page');
    if (cursor) cursors.add(cursor);
  } while (cursor);
  return accounts;
}

export function AdminResearchDocumentImport({ onDenied, onSaved }: { onDenied(): void; onSaved(): void }) {
  const [input, setInput] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [results, setResults] = useState<Record<number, SaveResult>>({});
  const [busy, setBusy] = useState<'preview' | 'save' | null>(null);
  const [message, setMessage] = useState('');
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const matched = rows.filter((row): row is ImportMatch => row.status === 'ready');
  const remaining = matched.filter(row => results[row.line]?.state !== 'saved');
  const savedCount = matched.length - remaining.length;
  const failedCount = remaining.filter(row => results[row.line]?.state === 'failed').length;

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || !input.trim()) return;
    const request = active.current = new AbortController();
    setBusy('preview');
    setMessage('Checking the Accepted roster…');
    setRows([]);
    setResults({});
    try {
      const accounts = await acceptedAccounts(request.signal);
      if (request.signal.aborted) return;
      const next = previewDocumentImport(input, accounts);
      const count = next.filter(row => row.status === 'ready').length;
      setRows(next);
      setMessage(next.length ? count + ' matched · ' + (next.length - count) + ' skipped.' : 'Paste at least one row with an account and document URL.');
    } catch (error) {
      if (request.signal.aborted) return;
      if (lostTeamAccess(error)) onDenied();
      else setMessage(adminMessage(error));
    } finally {
      active.current = null;
      if (!request.signal.aborted) setBusy(null);
    }
  }

  async function save() {
    if (active.current || !remaining.length) return;
    const request = active.current = new AbortController();
    const { signal } = request;
    setBusy('save');
    let saved = 0;
    let failed = 0;
    try {
      for (const [index, row] of remaining.entries()) {
        if (signal.aborted) return;
        setMessage('Saving link ' + (index + 1) + ' of ' + remaining.length + '…');
        try {
          const result = await adminRequest<{ folderUrl: string }>(
            '', { signal, body: { action: 'folder-link', userId: row.account.userId, folderUrl: row.url } },
          );
          if (result.folderUrl !== row.url) throw new Error('Assignment could not be confirmed');
          if (signal.aborted) return;
          saved++;
          setResults(current => ({ ...current, [row.line]: { state: 'saved' } }));
        } catch (error) {
          if (signal.aborted) return;
          if (lostTeamAccess(error)) { onDenied(); return; }
          failed++;
          setResults(current => ({ ...current, [row.line]: { state: 'failed', message: adminMessage(error) } }));
        }
      }
      setMessage((savedCount + saved) + ' saved · ' + failed + ' failed · ' + (rows.length - matched.length) + ' skipped.');
      if (saved) onSaved();
    } finally {
      active.current = null;
      if (!signal.aborted) setBusy(null);
    }
  }

  function note(row: ImportRow): string {
    if (row.status !== 'ready') return rowNotes[row.status];
    const result = results[row.line];
    if (result?.state === 'failed') return result.message;
    return result?.state === 'saved' ? 'Saved' : 'Ready to save';
  }

  return <details className="disclosure admin-document-import">
    <summary>Bulk assign research documents</summary>
    <form className="admin-invite" onSubmit={preview}>
      <label htmlFor="research-document-import">Participant names or emails and document links</label>
      <textarea id="research-document-import" rows={6} maxLength={300000} readOnly={!!busy}
        aria-describedby="research-document-import-help" value={input}
        onChange={event => { setInput(event.target.value); setRows([]); setResults({}); setMessage(''); }} />
      <p id="research-document-import-help" className="form-hint">Paste a two-column Markdown table or copy two columns from a spreadsheet. Use account emails for names that are ambiguous.</p>
      <button className="button secondary" type="submit" disabled={!!busy || !input.trim()}>Preview matches</button>
    </form>
    <p className="admin-result" role="status">{message}</p>
    {rows.length > 0 && <>
      <ul className="admin-document-import-results" aria-label="Import results">
        {rows.map(row => <li key={row.line}>
          <strong>{row.identity || 'Row ' + row.line}</strong>
          {row.account && <span> · {row.account.identifier}</span>}
          <span> · {note(row)}</span>
        </li>)}
      </ul>
      {remaining.length > 0 && <>
        <p className="form-hint">Saving replaces any existing link for the matched accounts.</p>
        <button className="button" type="button" onClick={() => void save()} disabled={!!busy}>
          {failedCount ? 'Retry failed links' : 'Save matched links'} ({remaining.length})
        </button>
      </>}
    </>}
  </details>;
}
