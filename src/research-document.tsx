import { useEffect, useState } from 'react';
import { validFolderLink } from './folder-link';
import type { ResearchDocumentResult } from '../server/participant-folders';

type ViewState = ResearchDocumentResult | { state: 'loading' };

export function researchDocumentResponse(body: unknown): ResearchDocumentResult {
  if (!body || typeof body !== 'object' || !('state' in body)) return { state: 'unavailable' };
  if (body.state === 'custom' && 'folderUrl' in body) {
    const folderUrl = validFolderLink(body.folderUrl);
    if (folderUrl) return { state: 'custom', folderUrl };
  }
  if (body.state === 'empty' || body.state === 'signed-out' || body.state === 'forbidden') return { state: body.state };
  return { state: 'unavailable' };
}

export function ResearchDocumentView({ value }: { value: ViewState }) {
  if (value.state === 'empty' || value.state === 'signed-out' || value.state === 'forbidden') return null;
  return <section className="section" aria-labelledby="research-document-title">
    <div className="shell">
      <h2 id="research-document-title">Your research document</h2>
      {value.state === 'custom'
        ? <div className="actions"><a className="button" href={value.folderUrl} target="_blank" rel="noopener noreferrer">Open research document<span className="sr-only"> (opens in a new tab)</span></a></div>
        : <p role="status">{value.state === 'loading' ? 'Checking for your research document…' : 'Your research document could not be checked. Reload Account to try again.'}</p>}
    </div>
  </section>;
}

export function ResearchDocument() {
  const [value, setValue] = useState<ViewState>({ state: 'loading' });
  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api/participant-folder', { credentials: 'same-origin', cache: 'no-store', signal: request.signal });
        const result = researchDocumentResponse(await response.json());
        if (!request.signal.aborted) setValue(response.ok || response.status === 401 || response.status === 403 ? result : { state: 'unavailable' });
      } catch {
        if (!request.signal.aborted) setValue({ state: 'unavailable' });
      }
    }
    void load();
    return () => request.abort();
  }, []);
  return <ResearchDocumentView value={value} />;
}
