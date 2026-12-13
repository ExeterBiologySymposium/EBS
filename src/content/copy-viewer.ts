import type { AuthStatus, MemberAccess, TeamAccess } from '../auth';
import type { editorialPages } from './pages';

type Audience = (typeof editorialPages)[keyof typeof editorialPages]['audience'];
export type CopyViewer = { ready: false } | { ready: true; key: string };

/** Which version of a page's copy this viewer reads. Account copy differs by member and team state. */
export function copyViewer(audience: Audience, auth: { status: AuthStatus; access: MemberAccess; teamAccess: TeamAccess }): CopyViewer {
  if (audience !== 'account') return { ready: true, key: audience };
  const { status, access, teamAccess } = auth;
  const member = status === 'signed-out' ? 'visitor'
    : status !== 'signed-in' ? null
      : access === 'accepted' ? 'accepted'
        : access === 'pending' || access === null ? 'pending'
          : null;
  return member ? { ready: true, key: `account/${member}/${teamAccess ?? 'none'}` } : { ready: false };
}

/** Last fetched copy per page and viewer, so a remount or re-check shows it instead of the built-in defaults. */
export function createCopyCache<T>(throttleMs: number) {
  const values = new Map<string, T>();
  const attempts = new Map<string, number>();
  const id = (page: string, viewer: string) => page + '\n' + viewer;
  return {
    get: (page: string, viewer: string) => values.get(id(page, viewer)),
    set(page: string, viewer: string, value: T) { values.set(id(page, viewer), value); },
    delete(page: string, viewer: string) { values.delete(id(page, viewer)); attempts.delete(id(page, viewer)); },
    /** Records a request, so focus and visibility events within the throttle window do not repeat it. */
    attempt(page: string, viewer: string, now: number) { attempts.set(id(page, viewer), now); },
    due(page: string, viewer: string, now: number) {
      const at = attempts.get(id(page, viewer));
      return at === undefined || now - at >= throttleMs;
    },
  };
}
