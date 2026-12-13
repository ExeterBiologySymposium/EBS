import { createContext, useContext, type ReactNode, type AnchorHTMLAttributes } from 'react';

export type AuthStatus = 'loading' | 'unavailable' | 'signed-out' | 'signed-in';
export type MemberAccess = 'checking' | 'pending' | 'accepted' | 'unavailable' | null;
export type TeamAccess = 'checking' | 'allowed' | 'denied' | 'unavailable' | null;
export type AuthState = {
  access: MemberAccess;
  userId?: string;
  registrationProfile?: { fullName: string | null; verifiedEmail: string | null };
  teamAccess: TeamAccess;
  teamOrganizationId: string | null;
  refreshAccess: () => void;
  status: AuthStatus;
  signIn: () => void;
  signUp: () => void;
  manageAccount: () => void;
  account: ReactNode;
};

// Prerender and the first browser render share a closed gate while Clerk loads.
export const initialAuth: AuthState = {
  status: 'loading', access: null, teamAccess: null, teamOrganizationId: null, refreshAccess() {}, signIn() {}, signUp() {}, manageAccount() {}, account: null,
};
export const AuthContext = createContext<AuthState>(initialAuth);

export function AccountControls() {
  const { status, signIn, signUp, account } = useContext(AuthContext);
  return <div className="account-controls" aria-label="Your account">
    {status === 'signed-in' ? account : status === 'signed-out' ? <>
      <button type="button" onClick={signIn}>Sign in</button>
      <button type="button" onClick={signUp}>Sign up</button>
    </> : <span role="status">{status === 'loading' ? 'Loading account…' : 'Sign-in unavailable'}</span>}
  </div>;
}

export function RegistrationLink({ href, children, className = 'button' }: {
  href?: string; children: ReactNode; className?: string;
}) {
  const { status, signIn } = useContext(AuthContext);
  if (!href) return <button className={className} type="button" disabled>{children}</button>;
  if (status === 'signed-in') return <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
  return <button type="button" className={className} onClick={signIn} disabled={status !== 'signed-out'}>
    {status === 'loading' ? 'Loading sign-in…' : status === 'unavailable' ? 'Sign-in unavailable — try again later' : <>Sign in to continue: {children}</>}
  </button>;
}

export function useMemberAccess() { return useContext(AuthContext).access; }
export function LearningLink({ children, href, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const { access, status } = useContext(AuthContext);
  return <a {...props} href={access === 'accepted' ? href : status === 'signed-in' ? '/account.html' : '/register.html'}>{children}</a>;
}
function accessHeading(status: AuthStatus, access: MemberAccess) {
  if (status === 'loading' || access === 'checking') return 'Checking your access…';
  if (status === 'signed-out') return 'Access to EBS resources';
  if (access === 'accepted') return 'Your account is accepted';
  if (access === 'pending') return 'Your account is pending approval';
  return 'Access check unavailable';
}
// Unlike the heading, the message checks signed-out and the member states before the loading state.
function accessMessage(status: AuthStatus, access: MemberAccess) {
  if (status === 'signed-out') return 'Sign in or create an account. The EBS team reviews accounts before granting access to member resources.';
  if (access === 'accepted') return 'You can now use all EBS member resources.';
  if (access === 'pending') return 'The EBS team will grant resource access after review. You can check your approval status from your Account page.';
  if (status === 'loading' || access === 'checking') return 'Please wait while we check your membership.';
  return 'We could not verify your membership. Try again, or contact the EBS team.';
}
function AccessActions() {
  const { status, access, signIn, signUp, refreshAccess } = useContext(AuthContext);
  if (status === 'signed-out') return <>
    <button className="button" type="button" onClick={signIn}>Sign in</button>
    <button className="button secondary" type="button" onClick={signUp}>Create an account</button>
  </>;
  if (status !== 'signed-in' || access === 'checking') return null;
  return <>
    <button className="button secondary" type="button" onClick={refreshAccess}>Check access again</button>
    {access === 'accepted' && <>
      <a className="button" href="datasets.html">Dataset library</a>
      <a className="button" href="events.html">Events</a>
    </>}
  </>;
}
export function AccessNotice({ asPage = false }: { asPage?: boolean }) {
  const { status, access } = useContext(AuthContext);
  const Heading = asPage ? 'h1' : 'h2';
  return <section className="member-access registration-focus" aria-labelledby="member-access-title">
    <Heading id="member-access-title">{accessHeading(status, access)}</Heading>
    <p role="status">{accessMessage(status, access)}</p>
    <div className="actions"><AccessActions /></div>
    <p><a href="contact.html">Contact the EBS team</a></p>
  </section>;
}
