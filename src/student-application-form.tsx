import { useContext } from 'react';
import { usePageCopyState } from './content/page-copy';
import { isStudentApplicationUrl, studentApplicationForm } from './content/urls';
import { AuthContext, RegistrationLink } from './auth';

export function StudentApplicationForm({ href, label }: { href?: string; label: string }) {
  const { status, registrationProfile } = useContext(AuthContext);
  const preview = usePageCopyState()?.preview;
  const trustedForm = isStudentApplicationUrl(href);
  const embed = status === 'signed-in' && !preview && trustedForm ? new URL(studentApplicationForm) : null;
  const name = registrationProfile?.fullName?.trim();
  const email = registrationProfile?.verifiedEmail?.trim();
  if (embed) {
    embed.searchParams.set('embedded', 'true');
    if (name || email) embed.searchParams.set('usp', 'pp_url');
    if (name) embed.searchParams.set('entry.327609807', name);
    if (email) embed.searchParams.set('entry.1433419627', email);
  }

  return <>
    {embed && (name || email) && <p className="small">Google Forms uses the name and verified email available in your EBS profile. Check your answers before submitting.</p>}
    {embed && <p className="small">If Google asks you to sign in, open the application in a new tab and sign in to Google there.</p>}
    <div className="actions"><RegistrationLink className={embed ? 'button secondary' : 'button'} href={preview ? undefined : trustedForm ? studentApplicationForm : href}>{label}</RegistrationLink></div>
    {embed && <div className="student-application-frame"><iframe className="student-application-embed" src={embed.href} title="EBS student application Google Form" width="640" height="2850" loading="lazy" referrerPolicy="no-referrer" /></div>}
  </>;
}
