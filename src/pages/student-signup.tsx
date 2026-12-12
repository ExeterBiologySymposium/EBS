import { usePageCopy, safeCopyUrl } from '../content/page-copy';
import { definition } from '../content/copy/student-signup';
import { StudentApplicationForm } from '../student-application-form';
import { ApplicationProgress } from '../application-progress';
import { ClosedStudentRegistration } from '../registration-eligibility';
import { useRegistrationStatus } from '../registration-status';
import { studentRegistrationDeadline } from '../schedule-details';

export default function PageContent() {
  const editorial = usePageCopy('student-signup', definition);
  const registration = useRegistrationStatus();
  if (registration !== 'open') return <div className="page-layout layout-student-signup"><div className="shell">
    <section className="page-heading"><h1>Student registration</h1></section>
    <section className="registration-focus"><ClosedStudentRegistration /></section>
  </div></div>;
  return <div className="page-layout layout-student-signup">
<div className={"shell"}>
<section className={"page-heading"}><a className={"back-link"} href={safeCopyUrl(editorial.pageHeading.hrefRegistrationOptions)}>{editorial.pageHeading.registrationOptions}</a><h1>{editorial.pageHeading.title}</h1><p className={"lead"}>{editorial.pageHeading.presentOriginalBiologyResearchParticipation100}</p><p>{editorial.pageHeading.openAllMiddleHighSchoolStudents}</p></section>
<section className={"registration-focus"}><h2>{editorial.beforeApply.beforeApply}</h2>
<p>Student registration closes <time dateTime={studentRegistrationDeadline.date}>{studentRegistrationDeadline.label}</time> at midnight Eastern, at the end of the day.</p>
<ul><li>{editorial.beforeApply.noPriorResearchExperienceRequired}</li><li>{editorial.beforeApply.presentResearchPosterPersonOrOnline}</li><li>{editorial.beforeApply.wetLabProjectsWillBeAccepted}</li><li>{editorial.beforeApply.projectsMayBeIndividualOrTeams}</li></ul><p className={"small"}>{editorial.beforeApply.registeringSchool + " "}<a href={safeCopyUrl(editorial.beforeApply.hrefUseSchoolRegistration)}>{editorial.beforeApply.useSchoolRegistration}</a>{"."}</p></section>
<ApplicationProgress submissionNote={editorial.beforeApply.signOpenApplicationNewTabComplete} approvalNote={editorial.beforeApply.welcomeEmail}>
<StudentApplicationForm href={safeCopyUrl(editorial.beforeApply.hrefOpenStudentApplication, "google-form")} label={editorial.beforeApply.openStudentApplication + ' (new tab)'} />
</ApplicationProgress>
<section className={"content-section reading"} id={"form"}><h2>{editorial.helpWithRegistration.helpWithRegistration}</h2><p>{editorial.helpWithRegistration.useStudentOrSchoolApplicationAbove + " "}<a href={safeCopyUrl(editorial.helpWithRegistration.hrefContactEbsTeam)}>{editorial.helpWithRegistration.contactEbsTeam}</a>{" " + editorial.helpWithRegistration.orEmail + " "}<a href={safeCopyUrl(editorial.helpWithRegistration.hrefExeterbiosymposiumGmailCom)}>{editorial.helpWithRegistration.exeterbiosymposiumGmailCom}</a>{"."}</p><p><a href={safeCopyUrl(editorial.helpWithRegistration.hrefReadParticipationEligibilityFaqs)}>{editorial.helpWithRegistration.readParticipationEligibilityFaqs}</a></p></section>
</div>
</div>; }
