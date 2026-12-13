import { createHash } from 'node:crypto';
import type { Change, Patch, store } from './store.js';

type Row = {
  name: string;
  email: string;
  selected: boolean;
  affiliation: string;
  route?: string;
  application?: string;
  submitted?: string;
  schoolConfirmed?: boolean;
  mentor?: { name: string; email: string; verified: boolean };
  document?: {
    url: string;
    contact: string;
    folderEditor: boolean;
    fileEditor: boolean;
    parentVerified: boolean;
    source?: string;
    indirect?: boolean;
    resolved?: boolean;
  };
  welcome?: { event: string; recipient: string; sent: string; sender: string; verified: boolean };
};
export type Capture = { workbook: string; sheet: number; title: string; capture: string; at: string; rows: Row[] };
type Target = {
  workbook: string;
  sheet: number;
  instance: string;
  database: string;
  mode: string;
  operator: string;
};
type Account = { id: string; name: string; verifiedEmails: string[]; accepted: boolean; link: string | null };
const normalize = (s: string) => s.trim().toLowerCase();
const valid = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function docId(url: string) {
  const match = /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]+)(?:[/?#][^\s\\]*)?$/.exec(url);
  if (!match || !URL.canParse(url) || /[\x00-\x1f<>"`]/.test(url)) return;
  const path = new URL(url).pathname;
  if (path.match(/^\/document\/(?:u\/\d+\/)?d\/([\w-]+)/)?.[1] === match[1]) return match[1];
}
const timestamp = (s: string) => /(Z|[+-]\d\d:\d\d)$/.test(s) && Date.parse(s) <= Date.now();
const canonical = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(canonical)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => [k, canonical(v)]),
        )
      : value;
const hash = (v: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(v)))
    .digest('hex');

export async function plan(
  input: Capture,
  target: Target,
  phase: string,
  lookup: (email: string) => Promise<Account | null>,
  repo: ReturnType<typeof store> | null,
) {
  if (
    !target.workbook ||
    !Number.isInteger(target.sheet) ||
    input.workbook !== target.workbook ||
    input.sheet !== target.sheet ||
    input.title !== 'Non-Exeter' ||
    !input.capture ||
    !timestamp(input.at) ||
    !['off', 'shadow', 'on'].includes(target.mode) ||
    !['seed', 'enrich'].includes(phase) ||
    !Array.isArray(input.rows) ||
    input.rows.some((r) => typeof r.selected !== 'boolean')
  )
    throw Error('Invalid source');
  const changes: Change[] = [];
  const report = [];
  const evidence = [];
  const selected = input.rows
    .filter((r) => r.selected)
    .sort((a, b) => normalize(a.email).localeCompare(normalize(b.email)));
  for (const row of selected) {
    const email = normalize(row.email);
    const holds: string[] = [];
    const entry = {
      user: '',
      link: null as string | null,
      email,
      name: row.name,
      holds,
      outcome: 'held',
      before: {} as Record<string, unknown>,
    };
    report.push(entry);
    evidence.push(row);
    if (
      !valid(email) ||
      email.endsWith('@exeter.edu') ||
      !row.name.trim() ||
      row.affiliation !== 'external' ||
      input.rows.filter((r) => normalize(r.email) === email).length !== 1
    ) {
      holds.push('identity');
      continue;
    }
    if (!repo) {
      entry.outcome = 'candidate';
      continue;
    }
    const user = await lookup(email);
    if (
      !user ||
      !user.verifiedEmails.includes(email) ||
      normalize(user.name) !== normalize(row.name) ||
      input.rows.filter((r) => user.verifiedEmails.includes(normalize(r.email))).length !== 1
    ) {
      holds.push('account');
      continue;
    }
    if (await repo.conflict(user.id, user.verifiedEmails)) {
      holds.push('duplicate-roster-account');
      continue;
    }
    entry.user = user.id;
    entry.link = user.link;
    const current = await repo.get(user.id);
    evidence.push({ user, current });
    if (
      (target.mode !== 'on' && !user.accepted) ||
      (current && (current.status !== 'accepted' || !user.verifiedEmails.includes(String(current.email))))
    ) {
      holds.push('status');
      continue;
    }
    const patch: Patch = {};
    if (phase === 'seed') {
      if (current) {
        entry.outcome = 'unchanged';
        continue;
      }
      if (
        target.mode === 'on' ||
        normalize(row.application ?? '') !== email ||
        !row.submitted ||
        !timestamp(row.submitted) ||
        !row.route ||
        !['individual', 'school'].includes(row.route) ||
        ((row.route === 'school' || Date.parse(row.submitted) >= Date.parse('2026-12-12T05:00:00Z')) &&
          row.schoolConfirmed !== true)
      ) {
        holds.push('admission');
        continue;
      }
      Object.assign(patch, { email, name: user.name, status: 'accepted', route: row.route });
    } else {
      if (!current) {
        holds.push('missing-roster');
        continue;
      }
      const { mentor, document, welcome } = row;
      if (document?.contact && normalize(document.contact) !== email) {
        holds.push('contact-mismatch');
        continue;
      }
      function propose(group: Patch) {
        if (!current) return;
        const keys = Object.keys(group);
        if (keys.every((k) => current[k] === group[k])) return;
        const latest = current[keys[0] === 'mentor_name' ? 'mentor_version' : 'document_version'];
        const imported = (current.field_versions as Record<string, number> | null)?.[keys[0]];
        if (
          (latest ?? undefined) !== imported ||
          keys.some((k) => current[k] && (current.baseline as Patch | undefined)?.[k] !== current[k])
        ) {
          holds.push('manual-edit:' + keys[0]);
          return;
        }
        Object.assign(patch, group);
      }
      if (
        mentor?.verified === true &&
        mentor.name.trim() &&
        valid(mentor.email) &&
        normalize(mentor.email) !== email
      )
        propose({ mentor_name: mentor.name.trim(), mentor_email: normalize(mentor.email) });
      else holds.push('mentor');
      const id = document && docId(document.url);
      if (
        !document ||
        !id ||
        document.url.length > 2048 ||
        document.url.includes('/../') ||
        !document.contact ||
        document.parentVerified !== true ||
        document.fileEditor !== true ||
        document.folderEditor !== true ||
        (document.indirect && document.resolved !== true) ||
        input.rows.filter((r) => r.document && docId(r.document.url) === id).length !== 1 ||
        (await repo.taken(user.id, document.url)) ||
        (user.link && user.link !== document.url)
      )
        holds.push('document');
      else {
        propose({ research_document_url: document.url });
        if (!user.link && target.mode !== 'on') holds.push('account-link-missing');
      }
      if (!current.welcome_sent_at && !current.welcome_sent_by) {
        if (
          welcome?.verified === true &&
          welcome.event === 'mentor-welcome' &&
          normalize(welcome.recipient) === email &&
          /^user_[a-zA-Z0-9]+$/.test(welcome.sender) &&
          timestamp(welcome.sent)
        )
          Object.assign(patch, { welcome_sent_at: welcome.sent, welcome_sent_by: welcome.sender });
        else holds.push('welcome-unverified-do-not-resend');
      }
    }
    if (Object.keys(patch).length) {
      entry.outcome = 'changed';
      for (const key of Object.keys(patch)) entry.before[key] = current?.[key] ?? null;
      changes.push({ user: user.id, version: Number(current?.version ?? 0), patch });
    } else if (!holds.length) entry.outcome = 'unchanged';
  }
  return {
    changes,
    report,
    digest: hash({ target, phase, evidence, changes, report }),
    capture: input.capture,
    time: Date.parse(input.at),
  };
}
type Plan = Awaited<ReturnType<typeof plan>>;
export function confirm(previous: Plan, fresh: Plan, digest: string) {
  if (
    previous.capture === fresh.capture ||
    fresh.time < previous.time ||
    Date.now() - fresh.time > 300000 ||
    previous.digest !== digest ||
    fresh.digest !== digest
  )
    throw Error('Refresh and review required');
}
