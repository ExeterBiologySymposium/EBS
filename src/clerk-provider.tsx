import { ClerkProvider, UserButton, useAuth, useClerk, useUser } from '@clerk/react';
import { Component, useEffect, useMemo, useState, useCallback, type ReactNode } from 'react';
import { AuthContext, initialAuth, type AuthState, type MemberAccess, type TeamAccess } from './auth';
import { safeReturnTo } from './access-policy';
import { withTimeout } from './abort';
import { AccessCheckError, checkMemberAccess, coalesced, keepWhileRevalidating, transientFailure } from './access-check';

class AuthErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

type MemberState = { userId: string | null; access: MemberAccess };
type TeamState = { userId: string | null; access: TeamAccess; organizationId: string | null };

function ClerkSession({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const clerk = useClerk();
  const { user } = useUser();
  const [member, setMember] = useState<MemberState>({ userId: null, access: null });
  const [team, setTeam] = useState<TeamState>({ userId: null, access: null, organizationId: null });
  const [revision, setRevision] = useState(0);
  const refreshAccess = useCallback(() => setRevision(value => value + 1), []);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const status = !hydrated ? 'loading' : clerk.status === 'error' ? 'unavailable' : !isLoaded ? 'loading' : isSignedIn ? 'signed-in' : 'signed-out';
  const userId = user?.id;
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    const controller = new AbortController();
    // Background revalidation keeps the last definite answer, so gated UI is not torn down.
    setMember(previous => keepWhileRevalidating(previous, userId) ? previous : { userId, access: 'checking' });
    checkMemberAccess(withTimeout(controller.signal, 15000)).then(access => {
      if (controller.signal.aborted) return;
      setMember({ userId, access });
      if (access === 'accepted') {
        const returnTo = safeReturnTo(new URLSearchParams(window.location.search).get('returnTo'));
        if (returnTo) window.location.replace(returnTo);
      }
    }).catch(error => {
      if (controller.signal.aborted) return;
      setMember(previous => keepWhileRevalidating(previous, userId) && transientFailure(error) ? previous : { userId, access: 'unavailable' });
    });
    return () => controller.abort();
  }, [isLoaded, isSignedIn, userId, revision]);
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !userId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setTeam(previous => keepWhileRevalidating(previous, userId) ? previous : { userId, access: 'checking', organizationId: null });
    const check = async () => {
      let repeat = false;
      try {
        const response = await fetch('/api/team-admin?action=status', { credentials: 'same-origin', cache: 'no-store', signal: withTimeout(controller.signal, 15000) });
        if (controller.signal.aborted) return;
        if ([401, 403].includes(response.status)) { setTeam({ userId, access: 'denied', organizationId: null }); return; }
        if (!response.ok) throw new AccessCheckError(response.status);
        const value = await response.json();
        if (controller.signal.aborted) return;
        if (value.state !== 'allowed' || typeof value.teamOrganizationId !== 'string') throw new AccessCheckError(response.status);
        repeat = true;
        setTeam({ userId, access: 'allowed', organizationId: value.teamOrganizationId });
      } catch (error) {
        if (controller.signal.aborted) return;
        // Network, timeout and 5xx failures say nothing about the account: keep the last answer and retry.
        const transient = transientFailure(error);
        repeat = transient;
        setTeam(previous => transient && keepWhileRevalidating(previous, userId) ? previous : { userId, access: 'unavailable', organizationId: null });
      }
      finally { if (repeat && !controller.signal.aborted) timer = setTimeout(check, 30000); }
    };
    void check();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [isLoaded, isSignedIn, userId, revision]);
  useEffect(() => {
    // A tab return fires both focus and visibilitychange; refresh once.
    const refresh = coalesced(refreshAccess);
    const update = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', update);
    return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', update); };
  }, [refreshAccess]);
  const access: MemberAccess = status !== 'signed-in' ? null : member.userId === userId ? member.access : 'checking';
  const teamAccess: TeamAccess = status !== 'signed-in' ? null : team.userId === userId ? team.access : 'checking';
  const teamOrganizationId = teamAccess === 'allowed' ? team.organizationId : null;
  const fullName = user?.fullName ?? null;
  const primaryEmail = user?.primaryEmailAddress;
  const verifiedEmail = primaryEmail?.verification?.status === 'verified' ? primaryEmail.emailAddress : null;
  const signedInUser = status === 'signed-in' && !!user;
  const value = useMemo<AuthState>(() => ({
    status, access, teamAccess, userId: status === 'signed-in' ? userId : undefined, teamOrganizationId, refreshAccess,
    registrationProfile: signedInUser ? { fullName, verifiedEmail } : undefined,
    signIn: () => clerk.openSignIn({ forceRedirectUrl: window.location.href, signUpForceRedirectUrl: window.location.href }),
    signUp: () => clerk.openSignUp({ forceRedirectUrl: window.location.href, signInForceRedirectUrl: window.location.href }),
    manageAccount: () => clerk.openUserProfile(),
    account: status === 'signed-in' ? <UserButton /> : null,
  }), [status, access, teamAccess, userId, teamOrganizationId, refreshAccess, signedInUser, fullName, verifiedEmail, clerk]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const unavailable = <AuthContext.Provider value={{ ...initialAuth, status: hydrated ? 'unavailable' : 'loading' }}>{children}</AuthContext.Provider>;
  if (!publishableKey) return unavailable;
  return <AuthErrorBoundary fallback={unavailable}>
    <ClerkProvider publishableKey={publishableKey} afterSignOutUrl="/" appearance={{ variables: {
      colorPrimary: '#a31f34', fontFamily: 'Helvetica, Arial, sans-serif', borderRadius: '4px',
    } }}>
      <ClerkSession>{children}</ClerkSession>
    </ClerkProvider>
  </AuthErrorBoundary>;
}
