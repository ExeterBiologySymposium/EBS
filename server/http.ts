// Shared HTTP helpers for the private API endpoints. Keep this module free of
// database and provider imports: middleware.ts loads it on every request.

export const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
  Vary: 'Cookie, Authorization',
};

/** A JSON response that is never cached or content-sniffed. */
export function privateJson(status: number, body: unknown, extraHeaders: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { ...privateHeaders, 'X-Content-Type-Options': 'nosniff', ...extraHeaders } });
}

/** CSRF check for writes: browsers always send Origin on cross-site POSTs. */
export function isSameOrigin(request: Request): boolean {
  return request.headers.get('origin') === new URL(request.url).origin;
}

export function isJsonRequest(request: Request): boolean {
  return request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json';
}

/**
 * Reads a JSON object body, enforcing maxBytes on the declared length and on the
 * bytes actually streamed. onError builds the endpoint's own error for 413/400.
 */
export async function readJsonBody(request: Request, maxBytes: number, onError: (status: 400 | 413) => Error): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > maxBytes) throw onError(413);
  const reader = request.body?.getReader();
  if (!reader) throw onError(400);
  const decoder = new TextDecoder();
  let text = '', size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw onError(413); }
      text += decoder.decode(next.value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw onError(400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw onError(400);
  return body as Record<string, unknown>;
}

/**
 * Logs an unexpected server error on one line. Only the error's name, code, status
 * and a shortened message are written: never the error object itself (provider
 * errors can carry request details), request bodies or email addresses.
 */
export function logUnexpected(scope: string, error: unknown): void {
  const value = (error && typeof error === 'object' ? error : {}) as { name?: unknown; code?: unknown; status?: unknown; message?: unknown };
  const text = (input: unknown) => String(input).replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/\s+/g, ' ').trim().slice(0, 200);
  // Subclasses such as ContentValidationError keep name 'Error'; their constructor says more.
  const name = error instanceof Error ? (error.name !== 'Error' ? error.name : error.constructor.name || error.name) : typeof error;
  const parts = [
    text(name),
    ...(typeof value.code === 'string' || typeof value.code === 'number' ? ['code=' + text(value.code)] : []),
    ...(typeof value.status === 'number' ? ['status=' + value.status] : []),
    ...(typeof value.message === 'string' && value.message ? [text(value.message)] : []),
  ];
  console.error(`[ebs:${scope}] unexpected error: ${parts.join(' ')}`);
}
