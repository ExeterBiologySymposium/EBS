import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { readFile } from 'node:fs/promises';

const vite = await createServer({ configLoader: 'runner', cacheDir: '.vite-cache', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
try {
  const { AuthContext, initialAuth } = await vite.ssrLoadModule('/src/auth.tsx');
  const { App } = await vite.ssrLoadModule('/src/site.tsx');
  const { RegistrationStatusContext, individualRegistrationStatus } = await vite.ssrLoadModule('/src/registration-status.ts');
  const beforeMidnight = Date.parse('2026-12-12T04:59:59.999Z');
  const midnight = beforeMidnight + 1;
  assert.equal(individualRegistrationStatus(beforeMidnight), 'open');
  assert.equal(individualRegistrationStatus(midnight), 'closed');
  const render = (state, page, time = beforeMidnight) => renderToString(h(RegistrationStatusContext.Provider, {
    value: individualRegistrationStatus(time),
  }, h(AuthContext.Provider, { value: { ...initialAuth, ...state } }, h(App, { page })))).replaceAll('<!-- -->', '');
  for (const teamAccess of ['checking', 'denied', 'unavailable', null]) {
    const html = render({ status: 'signed-in', access: 'accepted', teamAccess }, 'admin.html');
    assert(html.includes('<h1>EBS administration</h1>'));
    assert(!html.includes('Look up account'));
    assert(!html.includes('Pending participants'));
    assert(!render({ status: 'signed-in', teamAccess }, 'account.html').includes('Manage participants'));
  }
  const allowed = { status: 'signed-in', access: 'pending', teamAccess: 'allowed', teamOrganizationId: 'org_team' };
  assert(render(allowed, 'account.html').includes('Manage participants'));
  assert(render(allowed, 'admin.html').includes('Pending participants'));
  assert(render(allowed, 'admin.html').includes('Look up account'));
  assert(render(allowed, 'admin.html').includes('Destination'));
  assert(render(allowed, 'admin.html').includes('value="pending" selected'));
  const { ResearchDocumentView, researchDocumentResponse } = await vite.ssrLoadModule('/src/research-document.tsx');
  const custom = { state: 'custom', folderUrl: 'https://files.example.test/shared' };
  assert.deepEqual(researchDocumentResponse(custom), custom);
  assert.deepEqual(researchDocumentResponse({ ...custom, folderUrl: 'javascript:alert(1)' }), { state: 'unavailable' });
  const folder = renderToString(h(ResearchDocumentView, { value: custom }));
  assert.match(folder, /href="https:\/\/files\.example\.test\/shared"[^>]*>Open research document/);
  assert.doesNotMatch(folder, /Open my folder|Create my research folder|Link Google account/);
  assert.equal(renderToString(h(ResearchDocumentView, { value: { state: 'empty' } })), '');
  assert(render({ status: 'signed-out' }, 'admin.html').includes('Sign in'));
  assert(render({ status: 'loading' }, 'accept-invitation.html').includes('Accept your EBS invitation'));
  const { pageForUrl } = await vite.ssrLoadModule('/src/navigation.ts');
  const retired = ['datascience', 'python', 'rstudio', 'opensource', 'resources'];
  const { redirects } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  for (const route of ['admin.html', 'accept-invitation.html']) {
    assert.equal(pageForUrl(new URL('https://ebs.test/' + route)), route);
    const source = await readFile(new URL('../' + route, import.meta.url), 'utf8');
    assert(source.includes('noindex,nofollow'));
    assert(!(await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8')).includes('/' + route));
  }
  // Student copy: use the EBS account email, then review, Account access and the welcome email.
  const signup = render({ status: 'signed-out' }, 'student-signup.html');
  assert(signup.includes('In the Researcher Email field, enter the email you use to sign in to EBS.'));
  assert(signup.includes('the team sends you a welcome email from exeterbiosymposium@gmail.com with next steps.'));
  assert(!signup.includes('Open student application'));
  const signedInSignup = render({ status: 'signed-in', access: 'pending' }, 'student-signup.html');
  assert(signedInSignup.includes('Open student application'));
  assert.match(signedInSignup, /Student registration closes <time dateTime="2026-12-11">December 11, 2026/);
  assert.doesNotMatch(render({ status: 'signed-in', access: 'accepted' }, 'student-signup.html'), /<iframe/);
  const profile = { fullName: 'Taylor & Avery', verifiedEmail: 'taylor+ebs@example.test' };
  const withProfile = { status: 'signed-in', access: 'pending', registrationProfile: profile };
  const iframeUrl = html => {
    const source = /<iframe[^>]*src="([^"]+)"/.exec(html)?.[1];
    assert.ok(source, 'signed-in registration embeds the form');
    return new URL(source.replaceAll('&amp;', '&'));
  };
  assert.doesNotMatch(signup, /<iframe/);
  const application = render(withProfile, 'student-signup.html');
  const embedded = iframeUrl(application);
  const pendingAccount = render({ ...withProfile, userId: 'user_pending' }, 'account.html');
  assert.match(pendingAccount, /Submit your student application/);
  assert.match(pendingAccount, /next step toward acceptance/);
  assert.equal(iframeUrl(pendingAccount).href, embedded.href);
  assert.match(pendingAccount, /Open application in a new tab/);
  assert.match(pendingAccount, /Check approval status/);
  assert.match(pendingAccount, /I submitted my form/);
  const acceptedAccount = render({ ...withProfile, access: 'accepted' }, 'account.html');
  assert.match(acceptedAccount, /Check your acceptance email/);
  assert.match(acceptedAccount, /Contact your research mentor[\s\S]*Finalize your research question by[\s\S]*December 18, 2026/);
  for (const page of ['register.html', 'student-signup.html', 'account.html']) {
    const state = page === 'account.html' ? withProfile : { status: 'signed-out' };
    const closed = render(state, page, midnight);
    assert.match(closed, /Individual research-program registration is closed/);
    assert.match(closed, /Register through your school/);
    assert.match(closed, /Present completed research/);
    assert.doesNotMatch(closed, /<iframe|vgtVrsBm1UbBhwtv9|TUim3zpv2AwUpLx87/);
    if (page === 'account.html') assert.match(closed, /Check approval status/);
  }
  for (const page of ['schools.html', 'judges.html', 'contact.html', 'faq.html']) {
    const closed = render({ status: 'signed-out' }, page, midnight);
    assert.match(closed, /I want to apply as a student/);
    assert.doesNotMatch(closed, /wXrjJJb6XEtWvqEu8|1FAIpQLScEdi8Tn|id="contact-form"/);
  }
  assert.match(acceptedAccount, /exeterbiosymposium@gmail\.com.*spam folder/);
  assert.match(acceptedAccount, /href="https:\/\/discord\.gg\/Wu9SvxYs4y"[^>]*>Join the EBS Discord/);
  assert.doesNotMatch(acceptedAccount, /<iframe/);
  for (const state of [{ status: 'signed-out' }, { status: 'signed-in', access: 'unavailable' }]) {
    assert.doesNotMatch(render(state, 'account.html'), /<iframe|Check your acceptance email|discord\.gg/);
  }
  for (const page of retired) {
    assert.equal(pageForUrl(new URL('https://ebs.test/' + page + '.html')), null);
    assert.equal(redirects.find(rule => rule.source === '/' + page + '.html')?.destination, '/account.html');
    assert.doesNotMatch(acceptedAccount, new RegExp('href="(?:/)?' + page + '\\.html'));
  }
  const schedule = render({ status: 'signed-out' }, 'schedule.html');
  assert.match(schedule, /Registration and research deadlines[\s\S]*December 11, 2026[\s\S]*registration closes[\s\S]*December 18, 2026[\s\S]*March 12, 2027[\s\S]*April 9, 2027[\s\S]*Symposium day[\s\S]*schedule-body/);
  const { researchCheckpoints } = await vite.ssrLoadModule('/src/pages/schedule.tsx');
  const { researchersInitial } = await vite.ssrLoadModule('/src/content/defaults/researchers.ts');
  const entries = structuredClone(researchersInitial.timeline.entries);
  entries[3].date = 'Friday, December 25, 2026';
  assert.equal(researchCheckpoints(entries.toReversed())[0].date, entries[3].date);
  assert.equal(researchCheckpoints(entries.slice(0, 4))[0].date, 'Friday, December 18, 2026');
  assert.equal(embedded.origin, 'https://docs.google.com');
  assert.equal(embedded.searchParams.get('embedded'), 'true');
  assert.equal(embedded.searchParams.get('entry.327609807'), profile.fullName);
  assert.equal(embedded.searchParams.get('entry.1433419627'), profile.verifiedEmail);
  assert.match(application, /target="_blank" rel="noopener noreferrer">Open student application/);
  assert.equal(iframeUrl(signedInSignup).searchParams.has('entry.1433419627'), false);
  const { default: SignupPage } = await vite.ssrLoadModule('/src/pages/student-signup.tsx');
  const { EditorialDefaults, EditorialPreview } = await vite.ssrLoadModule('/src/content/page-copy.tsx');
  const { default: AccountPage } = await vite.ssrLoadModule('/src/pages/account.tsx');
  const { definition: accountDefinition } = await vite.ssrLoadModule('/src/content/copy/account.ts');
  const { definition } = await vite.ssrLoadModule('/src/content/copy/student-signup.ts');
  const { studentApplicationForm, shortStudentApplicationForm } = await vite.ssrLoadModule('/src/content/urls.ts');
  const { initialFields } = await vite.ssrLoadModule('/src/content/fields.ts');
  assert.equal(embedded.origin + embedded.pathname, studentApplicationForm);
  const defaults = initialFields(definition);
  const formWith = href => renderToString(h(RegistrationStatusContext.Provider, { value: 'open' }, h(AuthContext.Provider, { value: { ...initialAuth, ...withProfile } }, h(EditorialDefaults, {
    page: 'student-signup', content: { ...defaults, beforeApply: { ...defaults.beforeApply, hrefOpenStudentApplication: href } },
  }, h(SignupPage)))));
  assert.equal(iframeUrl(formWith(shortStudentApplicationForm)).searchParams.get('entry.1433419627'), profile.verifiedEmail);
  const replacement = formWith('https://forms.gle/futureForm');
  assert.match(replacement, /href="https:\/\/forms\.gle\/futureForm"/);
  assert.doesNotMatch(replacement, /<iframe|entry\.327609807|taylor\+ebs/);
  const preview = renderToString(h(AuthContext.Provider, { value: { ...initialAuth, ...withProfile } }, h(EditorialPreview, {
    page: 'student-signup', content: defaults, workspace: 'participants',
  }, h(SignupPage))));
  assert.doesNotMatch(preview, /<iframe|entry\.327609807|taylor\+ebs/);
  const accountPreview = renderToString(h(AuthContext.Provider, { value: { ...initialAuth, ...withProfile } }, h(EditorialPreview, {
    page: 'account', content: initialFields(accountDefinition), workspace: 'participants',
  }, h(AccountPage))));
  assert.doesNotMatch(accountPreview, /<iframe|docs\.google\.com|entry\.327609807|taylor\+ebs/);
  const faqPage = render({ status: 'signed-out' }, 'faq.html');
  assert(faqPage.includes('id="application-process"'));
  assert(faqPage.includes('the team sends you a welcome email from exeterbiosymposium@gmail.com'));
  assert(!/orientation|Zoom/i.test(faqPage.replace(/<dialog[\s\S]*?<\/dialog>/, '')));
  const { isAccountPath } = await vite.ssrLoadModule('/src/access-policy.ts');
  assert(isAccountPath('/admin.html'));
  assert(isAccountPath('/%61dmin.html'));
  assert(isAccountPath('/accept-invitation.html'));
  console.log('PASS: Team-only Account entry, denied/loading admin views, student registration copy, invitation landing route, navigation and private/noindex route policy.');
} finally { await vite.close(); }
