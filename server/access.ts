import { eventPosterPath, isProtectedPath, normalizedPath, protectedPageName, safeReturnTo } from '../src/access-policy.js';
import { isSameOrigin, logUnexpected, privateHeaders, privateJson } from './http.js';
import { OrganizationProblem } from './orgs/types.js';

export type Membership = 'accepted' | 'pending' | 'unassigned';
export interface AccessDependencies {
  authenticate(request: Request): Promise<string | null>;
  membership(userId: string): Promise<Membership>;
  isTeam?(userId: string): Promise<boolean>;
  enrollPending(userId: string): Promise<void>;
}
type AccessState = Membership | 'signed-out' | 'unavailable';
const json = (status: number, access: AccessState) => privateJson(status, { access }, status === 405 ? { Allow: 'GET, POST' } : {});
// Disabled organization pools surface as an expected 'configuration' problem; log everything else.
const unexpected = (scope: string, error: unknown) => { if (!(error instanceof OrganizationProblem)) logUnexpected(scope, error); };
const redirect = (location: string) => new Response(null, { status: 303, headers: { ...privateHeaders, Location: location } });

export function createAccessHandlers(dependencies: AccessDependencies) {
  async function state(request: Request): Promise<{ userId: string; access: Membership } | { userId: null; access: null }> {
    const userId = await dependencies.authenticate(request);
    return userId ? { userId, access: await dependencies.membership(userId) } : { userId: null, access: null };
  }
  return {
    async status(request: Request): Promise<Response> {
      if (request.method !== 'GET') return json(405, 'unavailable');
      try { const value = await state(request); return value.userId ? json(200, value.access) : json(401, 'signed-out'); }
      catch (error) { unexpected('access.status', error); return json(503, 'unavailable'); }
    },
    async enroll(request: Request): Promise<Response> {
      if (request.method !== 'POST') return json(405, 'unavailable');
      if (!isSameOrigin(request)) return json(403, 'unavailable');
      try {
        const value = await state(request);
        if (!value.userId) return json(401, 'signed-out');
        if (value.access === 'unassigned') {
          // Only this verified user can be enrolled, always into Pending.
          await dependencies.enrollPending(value.userId);
          return json(200, await dependencies.membership(value.userId));
        }
        return json(200, value.access);
      } catch (error) { unexpected('access.enroll', error); return json(503, 'unavailable'); }
    },
    async protect(request: Request): Promise<Response | null> {
      const url = new URL(request.url);
      if (/^\/register(?:[/.;]|$)/.test(normalizedPath(url.pathname))) {
        try {
          if (!await dependencies.authenticate(request)) return null;
          const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
          return redirect('/account.html' + (returnTo ? '?' + new URLSearchParams({ returnTo }) : ''));
        } catch (error) { unexpected('access.register', error); return json(503, 'unavailable'); }
      }
      if (!isProtectedPath(url.pathname)) return null;
      try {
        const value = await state(request);
        if (value.access === 'accepted') return null;
        // Team-only previews can display the existing poster even when the editor is not Accepted.
        if (value.userId && url.pathname === eventPosterPath && url.searchParams.get('preview') === '1' &&
            await dependencies.isTeam?.(value.userId)) return null;
        const page = protectedPageName(url.pathname);
        if (page) {
          const query = new URLSearchParams({ access: 'required', returnTo: `/${page}.html` });
          return redirect((value.userId ? '/account.html?' : '/register.html?') + query);
        }
        return json(value.userId ? 403 : 401, value.access ?? 'signed-out');
      } catch (error) { unexpected('access.protect', error); return json(503, 'unavailable'); }
    },
  };
}
