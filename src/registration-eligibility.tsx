import { useId, useState, type ReactNode } from 'react';
import { usePageCopyState } from './content/page-copy';
import { useRegistrationStatus } from './registration-status';
import { presenterForm } from './content/urls';

export function ClosedStudentRegistration() {
  const [route, setRoute] = useState('');
  const [ready, setReady] = useState(false);
  const preview = usePageCopyState()?.preview;
  const id = useId();
  return <div id="student-eligibility">
    <p><strong>Individual research-program registration is closed.</strong></p>
    <p>After December 11, you can register through your school or apply solely to present a completed research paper or poster.</p>
    <label htmlFor={id}>Which option applies to you?</label>
    <select className="registration-choice" id={id} value={route} onChange={event => { setRoute(event.target.value); setReady(false); }}>
      <option value="">Choose an option</option>
      <option value="school">Register through your school</option>
      <option value="present">Present completed research</option>
      <option value="neither">Neither applies to me</option>
    </select>
    <div aria-live="polite">
      {route === 'school' && <p>Ask your school’s EBS contact for the individual application. EBS confirms late research-program applications with your school.</p>}
      {route === 'present' && <>
        <p>Symposium presenters must already have a completed research paper or poster.</p>
        <label><input type="checkbox" checked={ready} onChange={event => setReady(event.target.checked)} /> I have a completed research paper or poster and am registering solely to present it at the symposium.</label>
        {ready && !preview && <div className="actions"><a className="button primary" href={presenterForm} target="_blank" rel="noopener noreferrer">Open EBS presenter form (new tab)</a></div>}
      </>}
      {route === 'neither' && <p>EBS does not review late applications sent through other forms.</p>}
    </div>
  </div>;
}

export function RegistrationAudience({ audience, children }: { audience: string; children: ReactNode }) {
  const status = useRegistrationStatus();
  const [choice, setChoice] = useState('');
  const id = useId();
  if (status === 'open') return children;
  return <>
    <label htmlFor={id}>What would you like to do?</label>
    <select className="registration-choice" id={id} value={choice} onChange={event => setChoice(event.target.value)}>
      <option value="">Choose an option</option>
      <option value="student">I want to apply as a student</option>
      <option value="continue">{audience}</option>
    </select>
    {choice === 'student' && <p><a href="student-signup.html#student-eligibility">Check student registration eligibility</a></p>}
    {choice === 'continue' && children}
  </>;
}
