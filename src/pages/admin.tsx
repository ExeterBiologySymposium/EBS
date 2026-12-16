import { usePageCopy, usePageCopyState } from '../content/page-copy';
import { definition } from '../content/copy/admin';
import { lazy, Suspense, useCallback, useContext, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AuthContext, type AuthStatus, type TeamAccess } from '../auth';
import { adminMessage, adminRequest, lostTeamAccess } from '../admin-api';
import { AdminRosterImport } from '../admin-roster-import';
import { AdminResearchDocumentImport } from '../admin-research-document-import';
import { folderLinkMaxLength, validFolderLink } from '../folder-link';
import type { Destination, Page, Result } from '../../server/orgs/types';

const ContentEditor = lazy(() => import('../content-editor'));
const TeamSettings = lazy(() => import('../team-organization-settings'));
type Participant = { userId: string; name: string; identifier: string; joinedAt: number; pending: boolean; accepted: boolean };
type Invitation = { id: string; email: string; destination: Destination; createdAt: number; expiresAt: number };
type Lookup = { mode: 'add'; userId: string; name: string; email: string } | { mode: 'invite'; email: string };
type Availability = Record<Destination, 'space-available' | 'will-create' | 'capacity-reached' | 'needs-review'>;
const label = (destination: Destination) => destination === 'pending' ? 'Pending' : 'Accepted';
const date = (timestamp: number) => new Date(timestamp).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'America/New_York' });
function resultMessage(result: Result): string {
  if (result.state === 'cleanup-needed') return 'Accepted — cleanup needed. Access is granted. Refresh Pending and use Retry cleanup.';
  if (result.state === 'already-invited') return `An invitation to ${label(result.destination)} already exists. No additional invitation was sent.`;
  if (result.state === 'already-accepted') return 'This participant is already Accepted. Their access has not been downgraded.';
  if (result.state === 'already-member') return `This participant already belongs to ${label(result.destination)}.`;
  if (result.state === 'invited') return `Invitation sent to ${label(result.destination)}. Membership begins when the invitation is accepted.`;
  return `Added to ${label(result.destination)}${result.destination === 'accepted' ? '. EBS resource access is now granted.' : ' for review.'}`;
}
const capacityText: Record<Availability[Destination], string> = {
  'space-available': 'Space available',
  'will-create': 'A new list will be created',
  'capacity-reached': 'Capacity reached',
  'needs-review': 'Allocation needs owner review',
};
function lookupSummary(lookup: Lookup) {
  if (lookup.mode === 'invite') return `Send an email invitation to ${lookup.email}.`;
  return `Existing verified account: ${lookup.name ? lookup.name + ' · ' : ''}${lookup.email}`;
}
function lookupOutcome(lookup: Lookup, destination: Destination) {
  if (lookup.mode === 'invite') return `They will join ${label(destination)} when they accept the invitation${destination === 'accepted' ? ', granting access to EBS resources.' : ' and wait for review.'}`;
  return destination === 'accepted'
    ? 'Adding this account to Accepted grants access immediately.'
    : 'This account will enter Pending for review. Already Accepted accounts keep their access.';
}
function addButtonLabel(busy: 'lookup' | 'save' | null, lookup: Lookup | null, destination: Destination) {
  if (busy === 'lookup') return 'Looking up account…';
  if (busy === 'save') return 'Saving…';
  if (!lookup) return 'Look up account';
  return lookup.mode === 'add' ? `Add to ${label(destination)}` : `Send ${label(destination)} invitation`;
}
function teamGateText(status: AuthStatus, teamAccess: TeamAccess) {
  if (status === 'signed-out') return 'Sign in with your EBS Team account to continue.';
  if (status === 'loading' || teamAccess === 'checking') return 'Checking team access…';
  if (teamAccess === 'denied') return 'This page is available to members of EBS Team.';
  return 'Team access is unavailable. Try again or contact the EBS account owner.';
}
function Pagination({ page, busy, onChange }: { page: Page<unknown>; busy: boolean; onChange(cursor: string | null): void }) {
  return <div className="actions admin-pagination" aria-label="Pagination">
    <button className="button secondary" type="button" disabled={busy || !page.previousCursor} onClick={() => onChange(page.previousCursor)}>Previous page</button>
    <span>{page.totalCount ? `${page.offset + 1}–${Math.min(page.offset + 25, page.totalCount)} of ${page.totalCount}` : '0 results'}</span>
    <button className="button secondary" type="button" disabled={busy || !page.nextCursor} onClick={() => onChange(page.nextCursor)}>Next page</button>
  </div>;
}
function useMounted() {
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return mounted;
}

function AddParticipant({ revision, onChanged, onDenied }: { revision: number; onChanged(): void; onDenied(): void }) {
  const editorial = usePageCopy('admin', definition);

  const [email, setEmail] = useState('');
  const [destination, setDestination] = useState<Destination>('pending');
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [capacityError, setCapacityError] = useState('');
  const [busy, setBusy] = useState<'lookup' | 'save' | null>(null);
  const busyRef = useRef(false);
  const [message, setMessage] = useState('');
  const mounted = useMounted();
  useEffect(() => {
    const controller = new AbortController();
    setAvailability(null); setCapacityError('');
    adminRequest<Availability>('action=availability', { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setAvailability(value); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (lostTeamAccess(error)) onDenied();
        else setCapacityError(adminMessage(error));
      });
    return () => controller.abort();
  }, [revision, onDenied]);
  const capacity = availability?.[destination];
  const open = capacity === 'space-available' || capacity === 'will-create';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true; setBusy(lookup ? 'save' : 'lookup'); setMessage('');
    try {
      if (!lookup) {
        const value = await adminRequest<Lookup>('', { body: { action: 'lookup', email } });
        if (mounted.current) setLookup(value);
      } else {
        if (!open) return;
        const body = lookup.mode === 'add'
          ? { action: 'add', userId: lookup.userId, email: lookup.email, destination }
          : { action: 'invite', email: lookup.email, destination };
        const value = await adminRequest<Result>('', { body });
        if (!mounted.current) return;
        setMessage(resultMessage(value));
        if (value.state === 'added' || value.state === 'invited') { setEmail(''); setLookup(null); }
        onChanged();
      }
    } catch (error) { if (mounted.current) { if (lostTeamAccess(error)) onDenied(); else { setMessage(adminMessage(error)); setLookup(null); } } }
    finally { busyRef.current = false; if (mounted.current) setBusy(null); }
  }
  const { addOrInvite } = editorial;
  return <section className="section admin-add"><div className="shell">
    <h2>{addOrInvite.addOrInviteParticipant}</h2>
    <p>{addOrInvite.choosePendingReviewOrAcceptedGrant}</p>
    <form className="admin-invite" onSubmit={submit}>
      <label htmlFor="participant-email">{addOrInvite.participantEmail}</label>
      <input id="participant-email" type="email" required maxLength={254} value={email}
        onChange={event => { setEmail(event.target.value); setLookup(null); setMessage(''); }} disabled={!!busy} autoComplete="email" />
      <label htmlFor="participant-destination">{addOrInvite.destination}</label>
      <select id="participant-destination" value={destination} disabled={!!busy} onChange={event => setDestination(event.target.value as Destination)}>
        <option value="pending">{addOrInvite.pending}</option>
        <option value="accepted">{addOrInvite.accepted}</option>
      </select>
      <p id="destination-capacity" role="status">{(capacity && capacityText[capacity]) || capacityError || 'Checking capacity…'}</p>
      {capacityError && <button className="button secondary" type="button" onClick={onChanged}>{addOrInvite.retryCapacityCheck}</button>}
      {lookup && <div className="admin-lookup" role="status">
        <p>{lookupSummary(lookup)}</p>
        <p>{lookupOutcome(lookup, destination)}</p>
      </div>}
      <button className="button" type="submit" disabled={!!busy || !!lookup && !open} aria-describedby="destination-capacity">{addButtonLabel(busy, lookup, destination)}</button>
    </form>
    <p className="admin-result" role="status" aria-live="polite">{message}</p>
  </div></section>;
}

function ResearchDocumentLinkForm({ userId, onDenied }: { userId: string; onDenied(): void }) {
  const fieldId = useId();
  const [url, setUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState('');
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const mounted = useMounted();

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    adminRequest<{ folderUrl: string | null }>(`action=folder-link&userId=${encodeURIComponent(userId)}`, { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setUrl(value.folderUrl ?? ''); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (lostTeamAccess(error)) onDenied();
        else setLoadError(adminMessage(error));
      });
    return () => controller.abort();
  }, [userId, retry, onDenied]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || url === null) return;
    const folderUrl = validFolderLink(url);
    if (url.trim() && !folderUrl) {
      setMessage('Enter a valid HTTP or HTTPS URL without a username or password.');
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const value = await adminRequest<{ folderUrl: string | null }>('', { body: { action: 'folder-link', userId, folderUrl } });
      if (!mounted.current) return;
      setUrl(value.folderUrl ?? '');
      setMessage(value.folderUrl ? 'Research document link saved.' : 'Research document link removed from Account.');
    } catch (error) {
      if (!mounted.current) return;
      if (lostTeamAccess(error)) onDenied();
      else setMessage(adminMessage(error));
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  if (loadError) return <><p role="alert">{loadError}</p><button className="admin-refresh" type="button" onClick={() => setRetry(value => value + 1)}>Retry loading the link</button></>;
  if (url === null) return <p role="status">Loading research document link…</p>;
  return <form className="admin-invite admin-folder-form" onSubmit={save}>
    <label htmlFor={fieldId}>Research document URL</label>
    <input id={fieldId} type="url" value={url} onChange={event => { setUrl(event.target.value); setMessage(''); }}
      readOnly={saving} maxLength={folderLinkMaxLength} autoComplete="off" aria-describedby={`${fieldId}-hint`} />
    <p id={`${fieldId}-hint`} className="form-hint">Grant the participant access on the linked service. Save an empty field to remove the link from Account.</p>
    <button className="button secondary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save document link'}</button>
    <p className="admin-folder-status" role="status">{message}</p>
  </form>;
}

function ParticipantResearchDocumentLink({ member, onDenied }: { member: Participant; onDenied(): void }) {
  const [opened, setOpened] = useState(false);
  return <details className="admin-folder-link" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
    <summary>Research document link<span className="sr-only"> for {member.identifier}</span></summary>
    {opened && <ResearchDocumentLinkForm userId={member.userId} onDenied={onDenied} />}
  </details>;
}

function ParticipantList({ group, revision, onChanged, onDenied }: { group: Destination; revision: number; onChanged(): void; onDenied(): void }) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [page, setPage] = useState<Page<Participant> | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const [message, setMessage] = useState('');
  const announcement = useRef<HTMLParagraphElement>(null);
  const mounted = useMounted();
  useEffect(() => {
    const controller = new AbortController(); setPage(null); setError('');
    adminRequest<Page<Participant>>(`action=members&group=${group}` + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setPage(value); })
      .catch(reason => {
        if (controller.signal.aborted) return;
        if (lostTeamAccess(reason)) onDenied();
        else setError(adminMessage(reason));
      });
    return () => controller.abort();
  }, [group, cursor, revision, reload, onDenied]);
  async function accept(member: Participant) {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(member.userId); setMessage('');
    try {
      const result = await adminRequest<Result>('', { body: { action: 'accept', userId: member.userId } });
      if (!mounted.current) return;
      setMessage(`${member.identifier}: ${resultMessage(result)}`); onChanged();
    } catch (reason) { if (mounted.current) { if (lostTeamAccess(reason)) onDenied(); else setMessage(`${member.identifier}: ${adminMessage(reason)}`); } }
    finally { busyRef.current = false; if (mounted.current) { setBusy(null); announcement.current?.focus(); } }
  }
  return <><h2>{label(group)} participants</h2>
    <p ref={announcement} className="admin-result" role="status" aria-live="polite" tabIndex={-1}>{message}</p>
    {error ? <div role="alert"><p>{error}</p><button className="button secondary" type="button" onClick={() => setReload(value => value + 1)}>Retry participant list</button></div> : !page ? <p role="status">Loading participants…</p> : <>
      {page.data.length ? <ul className="admin-members" aria-label={`${group} participants`}>{page.data.map(member => <li key={member.userId}>
        <div className="admin-member-info"><h3>{member.name || member.identifier}</h3>{member.name && <p>{member.identifier}</p>}<p className="small">Joined {date(member.joinedAt)} · {member.accepted ? member.pending ? 'Accepted — cleanup needed' : 'Accepted' : 'Pending review'}</p>
          {group === 'accepted' && <ParticipantResearchDocumentLink member={member} onDenied={onDenied} />}
        </div>
        {member.pending && <button className="button secondary" type="button" disabled={!!busy} aria-label={`${member.accepted ? 'Retry cleanup for' : 'Accept participant'} ${member.identifier}`} onClick={() => void accept(member)}>{busy === member.userId ? 'Saving…' : member.accepted ? 'Retry cleanup' : 'Accept participant'}</button>}
      </li>)}</ul> : <p>No {group} participants.</p>}
      <Pagination page={page} busy={!!busy} onChange={setCursor} />
    </>}
    <button className="admin-refresh" type="button" disabled={!!busy} onClick={() => setReload(value => value + 1)}>Refresh participant list</button>
  </>;
}

function InvitationList({ revision, onDenied }: { revision: number; onDenied(): void }) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [page, setPage] = useState<Page<Invitation> | null>(null);
  const [error, setError] = useState(''); const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setPage(null); setError('');
    adminRequest<Page<Invitation>>('action=invitations' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) setPage(value); })
      .catch(reason => {
        if (controller.signal.aborted) return;
        if (lostTeamAccess(reason)) onDenied();
        else setError(adminMessage(reason));
      });
    return () => controller.abort();
  }, [cursor, revision, reload, onDenied]);
  return <><h2>Outstanding invitations</h2>{error ? <div role="alert"><p>{error}</p><button className="button secondary" type="button" onClick={() => setReload(value => value + 1)}>Retry invitation list</button></div> : !page ? <p role="status">Loading invitations…</p> : <>
    {page.data.length ? <ul className="admin-members">{page.data.map(invite => <li key={invite.id}><div><h3>{invite.email}</h3><p>{label(invite.destination)} invitation · Sent {date(invite.createdAt)} · Expires {date(invite.expiresAt)}</p></div></li>)}</ul> : <p>No outstanding invitations.</p>}
    <Pagination page={page} busy={false} onChange={setCursor} />
  </>}<button className="admin-refresh" type="button" onClick={() => setReload(value => value + 1)}>Refresh invitations</button></>;
}

type Workspace = 'participants' | 'content' | 'settings';
function currentWorkspace(): Workspace {
  if (typeof window === 'undefined') return 'participants';
  if (new URLSearchParams(window.location.search).get('view') === 'content') return 'content';
  return /^#(?:\/|team-settings)/.test(window.location.hash) ? 'settings' : 'participants';
}

function AdminWorkspace({ teamOrganizationId }: { teamOrganizationId: string }) {
  const editorial = usePageCopy('admin', definition);

  const { refreshAccess } = useContext(AuthContext);
  const [revoked, setRevoked] = useState(false);
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState<Destination | 'invitations'>('pending');
  const [, setLocationChange] = useState(0);
  const onDenied = useCallback(() => { setRevoked(true); refreshAccess(); }, [refreshAccess]);
  const onChanged = useCallback(() => setRevision(value => value + 1), []);
  // The workspace follows the URL. Site navigation re-renders this component; hash links (including
  // Clerk's Team settings routes) only fire hashchange. Back/Forward is left to the site navigation,
  // so the website editor can still ask about unsaved changes before it closes.
  useEffect(() => {
    const update = () => setLocationChange(value => value + 1);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  if (revoked) return <section className="section"><div className="shell" role="alert"><p>{editorial.workspace.teamAccessHasChangedAdministrativeData}</p><a href="account.html">{editorial.workspace.returnAccount}</a></div></section>;
  const workspace = currentWorkspace();
  return <>
    <nav className="shell admin-sections" aria-label="Administration sections">
      <a href="admin.html" aria-current={workspace === 'participants' ? 'page' : undefined}>{editorial.workspace.participants}</a>
      <a href="admin.html?view=content" aria-current={workspace === 'content' ? 'page' : undefined}>{editorial.workspace.websiteContent}</a>
      <a href="admin.html#team-settings" aria-current={workspace === 'settings' ? 'page' : undefined}>{editorial.workspace.teamOrganizationSettings}</a>
    </nav>
    {workspace === 'content' ? <Suspense fallback={<section className="section"><div className="shell"><p role="status">Loading the website editor…</p></div></section>}><ContentEditor onDenied={onDenied} /></Suspense>
      : workspace === 'settings' ? <section className="section"><div className="shell"><Suspense fallback={<p role="status">Loading Team settings…</p>}><TeamSettings teamOrganizationId={teamOrganizationId} /></Suspense></div></section>
      : <>
        <div className="shell actions admin-tools"><button className="button secondary" type="button" onClick={onChanged}>{editorial.workspace.refreshListsCapacity}</button></div>
        <AddParticipant revision={revision} onChanged={onChanged} onDenied={onDenied} />
        <section className="section"><div className="shell">
          <div className="actions admin-views" aria-label="Participant views">{(['pending', 'accepted', 'invitations'] as const).map(value => <button key={value} type="button" className={`button ${view === value ? '' : 'secondary'}`} aria-pressed={view === value} onClick={() => setView(value)}>{value === 'invitations' ? 'Invitations' : label(value)}</button>)}</div>
          {view === 'accepted' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('roster') === '1' && <AdminRosterImport onDenied={onDenied} />}
          {view === 'accepted' && <AdminResearchDocumentImport onDenied={onDenied} onSaved={onChanged} />}
          {view === 'invitations' ? <InvitationList revision={revision} onDenied={onDenied} /> : <ParticipantList key={view} group={view} revision={revision} onChanged={onChanged} onDenied={onDenied} />}
        </div></section>
      </>}
  </>;
}

export default function AdminPage() {
  const editorial = usePageCopy('admin', definition);
  const preview = usePageCopyState();
  const { status, teamAccess, teamOrganizationId } = useContext(AuthContext);
  const allowed = status === 'signed-in' && teamAccess === 'allowed' && !!teamOrganizationId;
  const { pageHeading, workspace, addOrInvite } = editorial;
  let body;
  if (preview?.preview) body = <>
    <nav className="shell admin-sections" aria-label="Administration sections">
      <span>{workspace.participants}</span><span>{workspace.websiteContent}</span><span>{workspace.teamOrganizationSettings}</span>
    </nav>
    <section className="section"><div className="shell">
      {preview.workspace === 'participants' ? <>
        <h2>{addOrInvite.addOrInviteParticipant}</h2>
        <p>{addOrInvite.choosePendingReviewOrAcceptedGrant}</p>
        <label>{addOrInvite.participantEmail} <input disabled /></label>
      </> : <h2>{preview.workspace === 'settings' ? workspace.teamOrganizationSettings : workspace.websiteContent}</h2>}
    </div></section>
  </>;
  else if (allowed) body = <AdminWorkspace key={teamOrganizationId} teamOrganizationId={teamOrganizationId} />;
  else body = <TeamAccessGate />;
  return <div className="page-layout layout-admin">
    <section className="page-heading"><div className="shell">
      <p className="eyebrow">{pageHeading.ebsTeam}</p>
      <h1>{pageHeading.title}</h1>
      <p className="lead">{pageHeading.manageParticipantsInvitationsEditWebsiteContent}</p>
      <a href="account.html">{pageHeading.backAccount}</a>
    </div></section>
    {body}
  </div>;
}

function TeamAccessGate() {
  const { page } = usePageCopy('admin', definition);
  const { status, teamAccess, signIn, refreshAccess } = useContext(AuthContext);
  return <section className="section"><div className="shell">
    <p role="status">{teamGateText(status, teamAccess)}</p>
    {status === 'signed-out'
      ? <button className="button" type="button" onClick={signIn}>{page.sign}</button>
      : status === 'signed-in' && <button className="button secondary" type="button" onClick={refreshAccess}>{page.checkTeamAccessAgain}</button>}
  </div></section>;
}
