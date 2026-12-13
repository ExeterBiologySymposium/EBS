import { usePageCopy, safeCopyUrl, usePageCopyState } from '../content/page-copy';
import { definition } from '../content/copy/accept-invitation';
import { lazy, Suspense, useContext } from 'react';
import { AuthContext, type AuthStatus } from '../auth';
const InvitationSignIn = lazy(() => import('../invitation-sign-in'));

export default function AcceptInvitationPage() {
  const editorial = usePageCopy('accept-invitation', definition);
  const preview = usePageCopyState()?.preview;
  const { status } = useContext(AuthContext);
  return <div className="page-layout">
    <section className="page-heading">
      <div className="shell">
        <p className="eyebrow">{editorial.pageHeading.ebsMembership}</p>
        <h1>{editorial.pageHeading.title}</h1>
        <p className="lead">{editorial.pageHeading.continueWithEmailAddressInvitationWas}</p>
      </div>
    </section>
    <section className="section">
      <div className="shell">
        <InvitationAction preview={!!preview} status={status} />
        <p><a href={safeCopyUrl(editorial.page.hrefGoAccount)}>{editorial.page.goAccount}</a> · <a href={safeCopyUrl(editorial.page.hrefContactEbsTeam)}>{editorial.page.contactEbsTeam}</a></p>
      </div>
    </section>
  </div>;
}

function InvitationAction({ preview, status }: { preview: boolean; status: AuthStatus }) {
  if (preview) return <button type="button" disabled>Continue with invitation</button>;
  if (status === 'unavailable') return <p role="status">Sign-in is unavailable. Reload this page to try again.</p>;
  if (status === 'loading') return <p role="status">Loading invitation sign-in…</p>;
  return <Suspense fallback={<p role="status">Loading invitation sign-in…</p>}><InvitationSignIn /></Suspense>;
}
