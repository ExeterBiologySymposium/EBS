// Run by scripts/tsx-tests.test.mjs. Server rendering runs no effects, so the participant lists stay in
// their loading state here; org-ui.test.mjs covers the signed-in team workspace.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthContext, initialAuth, type AuthStatus, type TeamAccess } from '../../auth';
import { EditorialPreview } from '../../content/page-copy';
import AdminPage from '../admin';

const render = (status: AuthStatus, teamAccess: TeamAccess, teamOrganizationId: string | null = null) => renderToStaticMarkup(
  <AuthContext.Provider value={{ ...initialAuth, status, teamAccess, teamOrganizationId }}><AdminPage /></AuthContext.Provider>);

test('the team gate explains each access state and offers the matching action', () => {
  const signedOut = render('signed-out', null);
  assert.match(signedOut, /<p role="status">Sign in with your EBS Team account to continue\.<\/p><button class="button" type="button">/);
  assert.match(render('loading', null), /<p role="status">Checking team access…<\/p><\/div>/);
  assert.match(render('signed-in', 'checking'), /<p role="status">Checking team access…<\/p><button class="button secondary" type="button">/);
  assert.match(render('signed-in', 'denied'), /This page is available to members of EBS Team\./);
  assert.match(render('signed-in', 'unavailable'), /Team access is unavailable\. Try again or contact the EBS account owner\./);
  assert.match(render('signed-in', 'allowed'), /Team access is unavailable/, 'allowed without an organization id stays gated');
});

test('allowed team members get the participants workspace with a capacity check', () => {
  const html = render('signed-in', 'allowed', 'org_1');
  assert.match(html, /<nav class="shell admin-sections" aria-label="Administration sections"><a href="admin.html" aria-current="page">/);
  assert.match(html, /<p id="destination-capacity" role="status">Checking capacity…<\/p>/);
  assert.match(html, /<button class="button" type="submit" aria-describedby="destination-capacity">Look up account<\/button>/);
});

test('editor previews show the workspace outline without live controls', () => {
  const preview = (workspace: 'participants' | 'content' | 'settings') => renderToStaticMarkup(
    <EditorialPreview page="admin" content={{}} workspace={workspace}><AdminPage /></EditorialPreview>);
  assert.match(preview('participants'), /<label>[^<]+ <input disabled=""\/><\/label>/);
  assert.doesNotMatch(preview('content'), /<input/);
});
