import { editorFields, initialFields, type Field, type Value } from '../../src/content/fields.js';
import { editorialDefinitions } from './defaults.js';
import { privateHeaders } from '../access.js';
import { isRetiredReaderLink, isRetiredReaderPath } from '../../src/access-policy.js';
import { previousResearchSupportText, researchersInitial } from '../../src/content/defaults/researchers.js';
import {
  CONTENT_SCHEMA_VERSION, ContentValidationError, MAX_CONTENT_BYTES, contentPages, isPageKey, sameContent, validatePageContent,
  type PageContent, type PageKey,
} from '../../src/content/model.js';
import type { Actor, ContentStore, StoredPage } from './store.js';

export class ContentProblem extends Error {
  constructor(public readonly state: string, public readonly status = 503, public readonly detail: Record<string, unknown> = {}) { super(state); }
}
export type ContentDependencies = {
  /** False until the private tables exist and EBS_CONTENT_ENABLED=true: readers then get the initial content. */
  enabled: boolean;
  authenticate(request: Request): Promise<string | null>;
  /** Fresh server-side checks on every request; never cached or taken from the client. */
  isTeam(userId: string): Promise<boolean>;
  isAccepted(userId: string): Promise<boolean>;
  editorName(userId: string): Promise<string>;
  store(): ContentStore;
  initial(page: PageKey): unknown;
  scheduleInitial?(): Promise<{ content: unknown; source: 'current-schedule' | 'built-in-schedule' }>;
};

const messages: Record<string, string> = {
  'signed-out': 'Sign in to continue.',
  forbidden: 'Your account does not have access to this content.',
  'not-configured': 'Website editing has not been set up yet. Ask the site owner to complete the setup in docs/website-content.md.',
  conflict: 'Someone else saved this page after you opened it.',
  'no-changes': 'These changes are already live.',
  'not-found': 'That published version is not available.',
  'old-version': 'That version uses an older format and cannot be restored.',
  'too-large': 'This page is too large to save. Shorten it or remove some sections.',
  'invalid-request': 'This request was not valid. Reload the page and try again.',
  'blocked-origin': 'This request was blocked. Reload the page and try again.',
  configuration: 'Website content storage is not configured correctly. Contact the site owner.',
  unavailable: 'Website content is unavailable right now. Try again in a moment.',
};
function respond(status: number, value: object) {
  return Response.json(value, { status, headers: { ...privateHeaders, 'X-Content-Type-Options': 'nosniff' } });
}
const problem = (state: string, status: number, detail: Record<string, unknown> = {}) => new ContentProblem(state, status, detail);
const readActions = ['read', 'edit', 'history', 'version'];
const writeActions = { save: 'content,revision', publish: 'revision', restore: 'revision,version' } as const;
type WriteAction = keyof typeof writeActions;
const revisionValue = (value: unknown, minimum: number): value is number => Number.isSafeInteger(value) && (value as number) >= minimum && (value as number) < 2 ** 31;

async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > MAX_CONTENT_BYTES + 4096) throw problem('too-large', 413);
  const reader = request.body?.getReader();
  if (!reader) throw problem('invalid-request', 400);
  const decoder = new TextDecoder();
  let text = '', size = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > MAX_CONTENT_BYTES + 4096) { await reader.cancel(); throw problem('too-large', 413); }
      text += decoder.decode(next.value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  let body: unknown;
  try { body = JSON.parse(text); } catch { throw problem('invalid-request', 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw problem('invalid-request', 400);
  return body as Record<string, unknown>;
}

function upgradeGroup(value: unknown, defaults: object, removed: string[] = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const group = { ...defaults, ...value } as Record<string, unknown>;
  for (const key of removed) delete group[key];
  return group;
}

export function createContentHandlers(deps: ContentDependencies) {
  const forms = new Map(Object.entries(editorialDefinitions).map(([key, field]) => [key, editorFields(field)]));
  const initial = new Map<PageKey, PageContent>();
  // A broken built-in default is a deployment bug: fail closed as unavailable rather than render it.
  const definition = (page: PageKey): Field | undefined => (editorialDefinitions as Partial<Record<PageKey, Field>>)[page];
  const initialFor = (page: PageKey) => {
    if (!initial.has(page)) {
      try { initial.set(page, validatePageContent(page, deps.initial(page), definition(page))); } catch { throw problem('unavailable', 503); }
    }
    return initial.get(page)!;
  };
  // Upgrade saved copy as it is read, including drafts and archived versions.
  const validateStored = (page: PageKey, value: unknown) => {
    if (page === 'index' && value && typeof value === 'object' && 'questionsAnswers' in value) {
      const section = value.questionsAnswers;
      if (section && typeof section === 'object' && 'questions' in section && Array.isArray(section.questions)) {
        const questions = section.questions.filter(question => !(
          question?.question === 'Do I need to know how to code?' &&
          typeof question.link === 'string' && isRetiredReaderLink(question.link)
        ));
        value = { ...value, questionsAnswers: { ...section, questions } };
      }
    }
    if (page === 'researchers' && value && typeof value === 'object' && 'registration' in value) {
      const registration = value.registration;
      if (registration && typeof registration === 'object' && 'secondaryPage' in registration && typeof registration.secondaryPage === 'string') {
        const { secondaryPage, secondaryLabel } = researchersInitial.registration;
        if (isRetiredReaderPath(registration.secondaryPage)) {
          value = { ...value, registration: { ...registration, secondaryPage, secondaryLabel } };
        } else if (registration.secondaryPage === secondaryPage && 'secondaryLabel' in registration && registration.secondaryLabel === 'Browse the Dataset library') {
          value = { ...value, registration: { ...registration, secondaryLabel } };
        }
      }
    }
    if (page === 'researchers' && value && typeof value === 'object' && 'support' in value) {
      const support = value.support;
      if (support && typeof support === 'object' && 'body' in support) {
        const body = support.body;
        if (body && typeof body === 'object' && 'text' in body && body.text === previousResearchSupportText) {
          value = { ...value, support: { ...support, body: { ...body, text: researchersInitial.support.body.text } } };
        }
      }
    }
    if (page === 'datasets' && value && typeof value === 'object' && 'whichToolFitsData' in value) {
      const { codeNote } = initialFields(editorialDefinitions.datasets.fields.whichToolFitsData);
      value = { ...value, whichToolFitsData: upgradeGroup(value.whichToolFitsData, { codeNote },
        ['someDatasetsAlsoNeedLittleCode', 'hrefCoding', 'coding', 'hrefPython', 'python', 'entry', 'hrefRRstudio', 'rRstudio', 'lessons']) };
    }
    const retiredLinks = ['hrefResources', 'resources', 'hrefCoding', 'coding'];
    if (page === 'account' && value && typeof value === 'object' && !Array.isArray(value)) {
      const { applicationHeading, applicationInstructions, applicationNewTab, reviewInstructions } = initialFields(editorialDefinitions.account.fields.pendingAccount);
      const { emailHeading, emailInstructions } = initialFields(editorialDefinitions.account.fields.acceptedStatus);
      const record = value as Record<string, unknown>;
      value = {
        ...record,
        pendingAccount: upgradeGroup(record.pendingAccount, { applicationHeading, applicationInstructions, applicationNewTab, reviewInstructions }),
        acceptedStatus: upgradeGroup(record.acceptedStatus, { emailHeading, emailInstructions }),
        acceptedAccount: upgradeGroup(record.acceptedAccount, {}, [...retiredLinks, 'hrefResearchProjects', 'researchProjects']),
      };
    }
    if (page === 'account' && value && typeof value === 'object' && 'participantHelp' in value) {
      const help = value.participantHelp;
      if (help && typeof help === 'object' && 'howDoICreateOpenMy' in help && !('researchDocumentAccess' in help)
        && 'whereDoIFindMyResearch' in help && help.whereDoIFindMyResearch && typeof help.whereDoIFindMyResearch === 'object') {
        const { howDoICreateOpenMy: legacy, whereDoIFindMyResearch, ...otherHelp } = help;
        const defaults = initialFields(editorialDefinitions.account.fields.participantHelp);
        const contact = legacy && typeof legacy === 'object' ? {
          ...('hrefContactUs' in legacy ? { hrefContactUs: legacy.hrefContactUs } : {}),
          ...('contactUs' in legacy ? { contactUs: legacy.contactUs } : {}),
        } : {};
        value = { ...value, participantHelp: { ...otherHelp,
          researchDocumentAccess: { ...defaults.researchDocumentAccess, ...contact },
          whereDoIFindMyResearch: {
            ...whereDoIFindMyResearch,
            openFolderAboveMaterialsSharedWith: defaults.whereDoIFindMyResearch.openFolderAboveMaterialsSharedWith,
          },
        } };
      }
      if (value && typeof value === 'object' && 'participantHelp' in value &&
        value.participantHelp && typeof value.participantHelp === 'object' && 'whereDoIFindMyResearch' in value.participantHelp) {
        const participantHelp = value.participantHelp;
        value = { ...value, participantHelp: { ...participantHelp,
          whereDoIFindMyResearch: upgradeGroup(participantHelp.whereDoIFindMyResearch, {},
            [...retiredLinks, 'containsLatestResearchMaterialsVisit', 'codingResources']),
        } };
      }
    }
    const validated = validatePageContent(page, value, definition(page));
    if (page === 'researchers' && 'timeline' in validated) {
      const research = validated as typeof researchersInitial;
      const entries = research.timeline.entries.map(entry => {
        if (entry.description.text !== 'Submit your project idea and research plan. All four EBS co-heads review the submission and provide detailed written feedback for the next stage.') return entry;
        return { ...entry, description: { ...entry.description, text: researchersInitial.timeline.entries[3].description.text } };
      });
      return { ...research, timeline: { ...research.timeline, entries } };
    }
    return validated;
  };
  const stored = (page: PageKey, value: unknown, schemaVersion: number | null) => {
    if (schemaVersion !== CONTENT_SCHEMA_VERSION) throw problem('unavailable', 503);
    try { return validateStored(page, value); } catch { throw problem('unavailable', 503); }
  };
  // A publication never changes once made, so its validated form is reused while it stays live.
  const live = new Map<PageKey, { revision: number; content: PageContent }>();
  function published(page: PageKey, row: StoredPage): PageContent {
    if (!row.published || row.publishedRevision === null) return initialFor(page);
    const cached = live.get(page);
    if (cached?.revision === row.publishedRevision) return cached.content;
    const content = stored(page, row.published, row.publishedSchemaVersion);
    live.set(page, { revision: row.publishedRevision, content });
    return content;
  }
  async function editView(page: PageKey, row: StoredPage | null) {
    const schedule = page === 'schedule' && !row?.published && deps.scheduleInitial ? await deps.scheduleInitial() : undefined;
    const builtIn = schedule ? stored(page, schedule.content, CONTENT_SCHEMA_VERSION) : initialFor(page);
    return {
      page,
      ...(forms.has(page) ? { definition: forms.get(page) } : {}),
      revision: row?.revision ?? 0,
      draft: row ? stored(page, row.draft, row.schemaVersion) : builtIn,
      live: row?.published ? published(page, row) : builtIn,
      ...(schedule ? { initialSource: schedule.source } : {}),
      liveSource: row?.published ? 'published' : 'initial',
      editedAt: row?.editedAt ?? null,
      editedBy: row ? row.editedByName || 'An EBS Team member' : null,
      publishedRevision: row?.publishedRevision ?? null,
      publishedAt: row?.publishedAt ?? null,
      publishedBy: row?.published ? row.publishedByName || 'An EBS Team member' : null,
    };
  }
  async function actor(id: string): Promise<Actor> {
    // Profile names come from Clerk; keep only text PostgreSQL can store.
    const clean = (name: string) => name.slice(0, 200).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD').replace(/[\u0000-\u001f\u007f]/g, '').trim();
    try { return { id, name: clean(await deps.editorName(id)) }; } catch { return { id, name: '' }; }
  }

  async function handle(request: Request): Promise<Response> {
    if (request.method !== 'GET' && request.method !== 'POST') return respond(405, { error: 'Method not allowed.', state: 'method-not-allowed' });
    const url = new URL(request.url);
    const query = url.searchParams;
    const page = query.get('page');
    const action = query.get('action') ?? 'read';
    if ([...query.keys()].some(key => !['page', 'action', 'version'].includes(key)) || new Set(query.keys()).size !== [...query.keys()].length) throw problem('invalid-request', 400);
    if (!isPageKey(page)) return respond(400, { error: 'Unknown page.', state: 'unknown-page' });
    const write = request.method === 'POST';
    if (write ? !Object.hasOwn(writeActions, action) : !readActions.includes(action)) throw problem('invalid-request', 400);
    if (query.has('version') !== (action === 'version')) throw problem('invalid-request', 400);
    if (write) {
      if (request.headers.get('origin') !== url.origin) throw problem('blocked-origin', 403);
      if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw problem('invalid-request', 415);
    }

    const audience = contentPages[page].audience;
    const reader = action === 'read';
    if (reader && isRetiredReaderPath(contentPages[page].route)) return respond(404, { error: 'This page is retired.', state: 'unknown-page' });
    const userId = reader && audience === 'public' ? null : await deps.authenticate(request);
    if (!reader || audience === 'accepted' || audience === 'team') {
      if (!userId) throw problem('signed-out', 401);
      if (!(reader && audience === 'accepted' ? await deps.isAccepted(userId) : await deps.isTeam(userId))) throw problem('forbidden', 403);
    }
    if (reader) {
      const row = deps.enabled ? await deps.store().read(page) : null;
      let content = row ? published(page, row) : initialFor(page);
      if (page === 'account') {
        const { pageHeading, visitor, signedIn, pendingStatus, pendingAccount, acceptedStatus, acceptedAccount, participantHelp, team } = content as Record<string, unknown>;
        const accepted = userId ? await deps.isAccepted(userId) : false;
        const teamAccess = userId && await deps.isTeam(userId).catch(() => false);
        let studentApplicationUrl: string | undefined;
        if (userId && !accepted) {
          const signup = deps.enabled ? await deps.store().read('student-signup') : null;
          const beforeApply = signup?.published
            ? (published('student-signup', signup) as Value<typeof editorialDefinitions['student-signup']>).beforeApply
            : initialFields(editorialDefinitions['student-signup'].fields.beforeApply);
          studentApplicationUrl = beforeApply.hrefOpenStudentApplication;
        }
        content = { pageHeading, ...(userId ? { signedIn, pendingStatus } : { visitor }),
          ...(accepted ? { acceptedStatus, acceptedAccount, participantHelp } : userId ? { pendingAccount, studentApplicationUrl } : {}),
          ...(teamAccess ? { team } : {}) };
      }
      return respond(200, { content, ...(contentPages[page].template === 'fields' ? { published: Boolean(row?.published) } : {}) });
    }
    if (!deps.enabled) throw problem('not-configured', 503);
    const store = deps.store();
    if (action === 'edit') return respond(200, await editView(page, await store.read(page)));
    if (action === 'history') {
      const versions = await store.versions(page, 50);
      return respond(200, { versions: versions.map(entry => ({ revision: entry.revision, publishedAt: entry.publishedAt, publishedBy: entry.publishedByName || 'An EBS Team member' })) });
    }
    if (action === 'version') {
      const requested = Number(query.get('version'));
      if (!/^[1-9]\d{0,9}$/.test(query.get('version') || '') || !revisionValue(requested, 1)) throw problem('invalid-request', 400);
      const entry = await store.version(page, requested);
      if (!entry) throw problem('not-found', 404);
      if (entry.schemaVersion !== CONTENT_SCHEMA_VERSION) throw problem('old-version', 409);
      return respond(200, { revision: entry.revision, publishedAt: entry.publishedAt, publishedBy: entry.publishedByName || 'An EBS Team member', content: stored(page, entry.content, entry.schemaVersion) });
    }

    const body = await readJson(request);
    const fields = writeActions[action as WriteAction].split(','), keys = Object.keys(body).sort();
    if (keys.length !== fields.length || keys.some((key, index) => key !== fields[index])) throw problem('invalid-request', 400);
    const expected = body.revision;
    if (!revisionValue(expected, action === 'save' ? 0 : 1)) throw problem('invalid-request', 400);
    const conflict = async () => problem('conflict', 409, { revision: (await store.read(page))?.revision ?? 0 });
    if (action === 'save') {
      const content = validatePageContent(page, body.content, definition(page));
      const row = await store.saveDraft(page, expected, content, await actor(userId!));
      if (!row) throw await conflict();
      return respond(200, await editView(page, row));
    }
    if (action === 'publish') {
      const current = await store.read(page);
      if (!current || current.revision !== expected) throw await conflict();
      const draft = stored(page, current.draft, current.schemaVersion);
      if (sameContent(draft, (await editView(page, current)).live)) throw problem('no-changes', 409);
      const row = await store.publish(page, expected, await actor(userId!));
      if (!row) throw await conflict();
      return respond(200, await editView(page, row));
    }
    // Restoring copies a publication into the draft. It never publishes by itself.
    if (!revisionValue(body.version, 1)) throw problem('invalid-request', 400);
    const entry = await store.version(page, body.version);
    if (!entry) throw problem('not-found', 404);
    if (entry.schemaVersion !== CONTENT_SCHEMA_VERSION) throw problem('old-version', 409);
    let content: PageContent;
    try { content = validateStored(page, entry.content); } catch { throw problem('old-version', 409); }
    const row = await store.saveDraft(page, expected, content, await actor(userId!));
    if (!row) throw await conflict();
    return respond(200, await editView(page, row));
  }

  return async function contentHandler(request: Request): Promise<Response> {
    try { return await handle(request); }
    catch (error) {
      if (error instanceof ContentValidationError) return respond(400, { error: error.message, state: 'invalid', issues: error.issues.slice(0, 25) });
      if (error instanceof ContentProblem) return respond(error.status, { error: messages[error.state] || messages.unavailable, state: error.state, ...error.detail });
      return respond(503, { error: messages.unavailable, state: 'unavailable' });
    }
  };
}
