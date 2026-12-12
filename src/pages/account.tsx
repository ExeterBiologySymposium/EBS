import { usePageCopy, safeCopyUrl, usePageCopyState } from '../content/page-copy';
import { definition } from '../content/copy/account';
import { lazy, Suspense, useContext } from 'react';
import { AuthContext } from '../auth';
import { ApplicationSubmissionCheck } from '../application-progress';
import { StudentApplicationForm } from '../student-application-form';
import { studentApplicationForm } from '../content/urls';
import { ClosedStudentRegistration } from '../registration-eligibility';
import { useRegistrationStatus } from '../registration-status';
import { researchQuestionDeadline, studentRegistrationDeadline } from '../schedule-details';
const ParticipantHelp = lazy(() => import('../content/readers/participant-help'));
const AcceptedAccount = lazy(() => import('./accepted-account'));

export default function AccountPage() {
  const editorial = usePageCopy('account', definition);
  const registration = useRegistrationStatus();
  const copyState = usePageCopyState();
  const preview = copyState?.preview;
  const publishedFormUrl = copyState?.content.studentApplicationUrl;
  const formUrl = typeof publishedFormUrl === 'string' ? safeCopyUrl(publishedFormUrl, 'google-form') : studentApplicationForm;
  const { status, access, teamAccess, signIn, refreshAccess, manageAccount } = useContext(AuthContext);
  const checking = status === 'loading' || access === 'checking';
  const accepted = status === 'signed-in' && access === 'accepted';
  const pending = status === 'signed-in' && (access === 'pending' || access === null);
  const message = checking ? editorial.pageHeading.checking : status === 'signed-out' ? editorial.visitor.message :
    accepted ? editorial.acceptedStatus.message : pending ? editorial.pendingAccount.message : editorial.pageHeading.unavailable;
  const checkApproval = <button className="button secondary" type="button" onClick={refreshAccess} disabled={checking}>{checking ? editorial.pageHeading.approvalChecking : editorial.pendingStatus.checkApproval}</button>;
  const accountActions = (
      <div className="actions">
        {status === 'signed-out' && <button className="button" type="button" onClick={signIn}>{editorial.visitor.sign}</button>}
        {status === 'signed-in' && <>
          {!accepted && !pending && checkApproval}
          <button className="button secondary" type="button" onClick={manageAccount}>{editorial.signedIn.accountSettings}</button>
          {teamAccess === 'allowed' && editorial.team && <a className="button secondary" href={safeCopyUrl(editorial.team.hrefManageParticipants)}>{editorial.team.manageParticipants}</a>}
          {teamAccess === 'allowed' && editorial.team && <a className="button secondary" href={safeCopyUrl(editorial.team.hrefEditWebsiteContent)}>{editorial.team.editWebsiteContent}</a>}
        </>}
        {(!pending || registration === 'open') && <a className="button secondary" href={safeCopyUrl(editorial.pageHeading.hrefContactEbsTeam)}>{editorial.pageHeading.contactEbsTeam}</a>}
      </div>
  );
  return <div className="page-layout layout-account">
    <section className="page-heading"><div className="shell"><p className="eyebrow">{editorial.pageHeading.ebsMembership}</p><h1>{editorial.pageHeading.title}</h1><p className="lead" role="status" aria-live="polite">{message}</p>
      {!accepted && !pending && accountActions}
    </div></section>
    {pending && <section className="shell pending-application" aria-labelledby="pending-application-title">
      <h2 id="pending-application-title">{registration === 'open' ? editorial.pendingAccount.applicationHeading : 'Student application'}</h2>
      {registration === 'open' && <>
        <p>Student registration closes <time dateTime={studentRegistrationDeadline.date}>{studentRegistrationDeadline.label}</time> at midnight Eastern, at the end of the day.</p>
        <p>{editorial.pendingAccount.applicationInstructions}</p>
      </>}
      {registration === 'closed' && <ClosedStudentRegistration />}
      <p>{editorial.pendingAccount.reviewInstructions}</p>
      <div className="actions">{checkApproval}</div>
      {registration === 'open' && <StudentApplicationForm href={formUrl} label={editorial.pendingAccount.applicationNewTab} />}
      <ApplicationSubmissionCheck />
    </section>}
    {pending && <section className="section" aria-labelledby="pending-help-title"><div className="shell reading">
      <h2 id="pending-help-title">{editorial.pendingAccount.whileWait}</h2>
      <details className="disclosure" id="pending-access"><summary>{editorial.pendingAccount.whyMyAccountPending}</summary>
        <p>{editorial.pendingAccount.ebsTeamReviewsApplicationsBeforeApproving}</p>
      </details>
      {registration === 'open' && <details className="disclosure" id="application-process"><summary>{editorial.pendingAccount.haveICompletedMyApplication}</summary>
        <p>{editorial.pendingAccount.creatingAnAccountOnlyFirstStep + " "}<a href={safeCopyUrl(editorial.pendingAccount.hrefStudentRegistration)}>{editorial.pendingAccount.studentRegistration}</a>{editorial.pendingAccount.usingSameEmailAsTheirEbs}</p>
      </details>}
      <details className="disclosure" id="approved-access"><summary>{editorial.pendingAccount.iReceivedApprovalWhyAmI}</summary>
        <p>{editorial.pendingAccount.signWithAccountMatchingApplicationEmail + " "}<strong>{editorial.pendingAccount.checkApprovalStatus}</strong>{" " + editorial.pendingAccount.aboveIfItStillShowsPending + " "}<a href={safeCopyUrl(editorial.pendingAccount.hrefContactEbsTeam)}>{editorial.pendingAccount.contactEbsTeam}</a>{editorial.pendingAccount.ifHaveNotHeardBackWithin}</p>
      </details>
    </div></section>}
    {pending && <div className="shell account-secondary">{accountActions}</div>}
    {accepted && <>
      <section className="shell pending-application" aria-labelledby="research-next-steps">
        <h2 id="research-next-steps">Start your research</h2>
        <p>Contact your research mentor. Finalize your research question by <time dateTime={researchQuestionDeadline.date}>{researchQuestionDeadline.label}</time>.</p>
      </section>
      <section className="shell account-welcome" aria-labelledby="acceptance-email-title">
        <div><h2 id="acceptance-email-title">{editorial.acceptedStatus.emailHeading}</h2><p>{editorial.acceptedStatus.emailInstructions}</p></div>
        <a className="button primary" href={safeCopyUrl(editorial.acceptedStatus.hrefJoinEbsDiscord)} target="_blank" rel="noopener noreferrer">{editorial.acceptedStatus.joinEbsDiscord}</a>
      </section>
      <Suspense fallback={<section className="section"><div className="shell" role="status">Loading participant help…</div></section>}>{preview ? <ParticipantHelp /> : <AcceptedAccount />}</Suspense>
      <section className="section account-destinations"><div className="shell"><h2>{editorial.acceptedAccount.exploreEbs}</h2><div className="account-destination-links">
        <a href={safeCopyUrl(editorial.acceptedAccount.hrefDatasetLibrary)}>{editorial.acceptedAccount.datasetLibrary}</a>
        <a href={safeCopyUrl(editorial.acceptedAccount.hrefEvents)}>{editorial.acceptedAccount.events}</a>
      </div></div></section>
      <div className="shell account-secondary">{accountActions}</div>
    </>}
  </div>;
}
