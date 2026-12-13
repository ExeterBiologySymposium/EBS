import { usePageCopy, safeCopyUrl, usePageCopyState } from '../content/page-copy';
import { definition } from '../content/copy/register';
import { useContext, useEffect } from 'react';
import { AuthContext } from '../auth';
import { safeReturnTo } from '../access-policy';
import AccountPage from './account';
import { AccessNotice } from '../auth';
import { ClosedStudentRegistration } from '../registration-eligibility';
import { useRegistrationStatus } from '../registration-status';

export default function PageContent() {
  const editorial = usePageCopy('register', definition);
  const preview = usePageCopyState()?.preview;
  const {status}=useContext(AuthContext);
  const registration = useRegistrationStatus();
  useEffect(()=>{
    if (preview || status!=='signed-in' || registration!=='open') return;
    const returnTo=safeReturnTo(new URLSearchParams(window.location.search).get('returnTo'));
    window.location.replace('/account.html'+(returnTo?'?'+new URLSearchParams({returnTo}):''));
  },[status, preview, registration]);
  if (registration === 'closed') return <div className="page-layout layout-register">
    <div className="shell">
      <section className="page-heading"><h1>{editorial.pageHeading.title}</h1></section>
      <section className="registration-focus"><ClosedStudentRegistration /></section>
    </div>
  </div>;
  if (status==='signed-in') return <AccountPage/>;
  if (status!=='signed-out') {
    const loading=status==='loading';
    return <div className="page-layout shell">
      <section className="page-heading">
        <h1>{loading?'Checking your account…':'Sign-in unavailable'}</h1>
        <p role="status">{loading?'Please wait while we check your account.':'Try again later, or contact the EBS team.'}</p>
        <p><a href={safeCopyUrl(editorial.pageHeading.hrefContactEbsTeam)}>{editorial.pageHeading.contactEbsTeam}</a></p>
      </section>
    </div>;
  }
  const { pageHeading, students, schoolsEducators, judges, helpChoosingAnApplication: help } = editorial;
  return <div className="page-layout layout-register">
    <div className="shell">
      <section className="page-heading">
        <h1>{pageHeading.title}</h1>
        <p className="lead">{pageHeading.chooseOneRouteSignOrCreate}</p>
        <p>{pageHeading.april25th2027PersonOnlineParticipation}</p>
      </section>
      <div className="registration-options registration-routes">
        <section>
          <h2>{students.students}</h2>
          <p>{students.middleHighSchoolStudentsPresentingOriginal}</p>
          <div className="actions"><a className="button primary" href={safeCopyUrl(students.hrefStudentRegistration)}>{students.studentRegistration}</a></div>
        </section>
        <section>
          <h2>{schoolsEducators.schoolsEducators}</h2>
          <p>{schoolsEducators.educatorsCounselorsAdministratorsSharingEbsWith}</p>
          <div className="actions"><a className="button secondary" href={safeCopyUrl(schoolsEducators.hrefSchoolRegistration)}>{schoolsEducators.schoolRegistration}</a></div>
        </section>
        <section>
          <h2>{judges.judges}</h2>
          <p>{judges.researchersProfessionalsWhoWantEvaluateStudent}</p>
          <div className="actions"><a className="button secondary" href={safeCopyUrl(judges.hrefJudgeRecruitment)}>{judges.judgeRecruitment}</a></div>
        </section>
      </div>
      <AccessNotice/>
      <section className="content-section reading" id="form">
        <h2>{help.helpChoosingAnApplication}</h2>
        <p>
          {help.signupPagesLinkApplicationFormsIf + " "}
          <a href={safeCopyUrl(help.hrefContactEbsTeam)}>{help.contactEbsTeam}</a>
          {" " + help.orEmail + " "}
          <a href={safeCopyUrl(help.hrefExeterbiosymposiumGmailCom)}>{help.exeterbiosymposiumGmailCom}</a>.
        </p>
        <p><a href={safeCopyUrl(help.hrefReadParticipationEligibilityTimelineFaqs)}>{help.readParticipationEligibilityTimelineFaqs}</a></p>
      </section>
    </div>
  </div>;
}
