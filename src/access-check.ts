import type { MemberAccess, TeamAccess } from './auth';

export class AccessCheckError extends Error {
  constructor(public readonly status: number) { super('Access check failed'); }
}

/** A failure that says nothing about the account (network error, timeout or server error). */
export function transientFailure(error: unknown): boolean {
  return !(error instanceof AccessCheckError) || error.status === 0 || error.status >= 500;
}

async function accessRequest(method: 'GET' | 'POST', signal: AbortSignal): Promise<unknown> {
  const response = await fetch('/api/access', { method, credentials: 'same-origin', cache: 'no-store', signal });
  if (!response.ok) throw new AccessCheckError(response.status);
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === 'object' ? (body as { access?: unknown }).access : undefined;
}

/** Reads membership with GET. Only an account the server reports as unassigned is enrolled, with POST. */
export async function checkMemberAccess(signal: AbortSignal): Promise<Exclude<MemberAccess, 'checking' | null>> {
  let access = await accessRequest('GET', signal);
  if (access === 'unassigned') access = await accessRequest('POST', signal);
  return access === 'accepted' ? 'accepted' : access === 'pending' ? 'pending' : 'unavailable';
}

/** Runs `run` at most once per `windowMs`, so focus and visibilitychange on a tab return cause one refresh. */
export function coalesced(run: () => void, windowMs = 1000, now: () => number = Date.now): () => void {
  let last = -Infinity;
  return () => {
    const time = now();
    if (time - last < windowMs) return;
    last = time;
    run();
  };
}

/** A background re-check keeps a definite answer for the same user instead of resetting it to 'checking'. */
export function keepWhileRevalidating(previous: { userId: string | null; access: MemberAccess | TeamAccess }, userId: string): boolean {
  return previous.userId === userId && (previous.access === 'accepted' || previous.access === 'pending' || previous.access === 'allowed' || previous.access === 'denied');
}
