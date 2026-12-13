# EBS "badly written code" sweep: final report

## Status (cleanup of 2026-12-13)

**Fixed or largely fixed by the cleanup batches (A–E):**
- **1. Background re-checks:** the last resolved access is kept while revalidating (`keepWhileRevalidating`). Page copy is cached, `ProtectedPage` passes `key`, and the provider value is memoized.
- **3. Sources of truth (part):** the registration gate derives from `closesAt`, and the schedule shares `openingRows`.
- **4. Error handling (part):** `logUnexpected` is in every server/api catch-all. A shared `withTimeout` replaces `AbortSignal.any`, and `adminRequest` parses defensively (`AdminRequestError`).
- **7. Duplication (part):** `server/http.ts` holds the shared response and request helpers, `POOL_SEAT_LIMIT` and the other constants are in `server/orgs/types.ts`, the editor limits come from `contentLimits`, and vite reads a single `protectedChunks` list.
- **8. Accessibility (part):**
  - The error summary now shows "…and N more".
  - The "about {title}" sr-only suffix renders cleanly.
  - The carousel Pause/Play control (WCAG 2.2.2) is still open.
- **9. Navigation (part):**
  - Scroll-memory writes are debounced and flushed on pagehide.
  - `revealHash` is exported.
  - `protected-pages.tsx` still dispatches a synthetic `hashchange`.
- **10. Build and deploy:** Drive leftovers and the cohort finder are removed.
  - Retired pages are gone from the content model and editor.
  - `vercel.json` sends anti-framing and hardening headers, and every retired route (including /projects.html) redirects permanently.
  - pglite is a devDependency, so the SQL tests run.
  - `npm test`, `test:seo` and `test:ux` were added, `check` runs typecheck, tests and the SEO check, and the build runs the SEO check.
  - Build tools moved to devDependencies, and `npm audit fix` was applied.
- **12. Dead code (part):** the retired-page CSS, the lesson template and the Drive modules were deleted.

**Deliberately deferred.** These items change the stored content shape or need a product decision:
- CMS copy for the hard-coded closed-registration text (theme 6).
- Text-keyed behavior, such as team role grouping and the hero fact label (theme 5).
- A legal `lastUpdated` date (theme 3).
- Reconciling the catalog's fixed lists by id (theme 2).
- A server-side enrollment cutoff (theme 4, fix #5).
- Unifying navigation gating (`gatedLink`/`canSee`, theme 7).
- Stable editor index keys (theme 14).

Items not listed under either heading (most of themes 11, 13 and 15) remain open.

---

**Scope:** about 210 findings from server/, api/, src/, styles, scripts and config. Every finding came back `verified: true`, so none is outright unverified. Some were only partly confirmed, or the verifier changed the recommended fix; those are listed at the end. Severities below are the verifier's, after any downgrades.

---

## Themes, ranked by impact

### 1. Background access re-checks tear down the live UI (HIGH)
**Why it's bad:** Every `focus` or `visibilitychange` resets member and team access to `'checking'`. Everything gated on access then unmounts:
- `ContentEditor` loses unsaved drafts.
- Member pages swap to `AccessNotice`.
- Editorial copy falls back to the built-in defaults.
- The page jumps to its hash target.

Both events fire on a tab return, so every API call is sent twice.

**Where:**
- `src/clerk-provider.tsx:26,44,63` (root cause)
- `src/content/page-copy.tsx:91`: copy is dropped while access is checking. The `let at = 0` at line 67 resets the 15 s throttle on every effect run.
- `src/content/page-copy.tsx:54-57`: viewer state is a ':'-joined string, and readiness is tested with `startsWith(':')`.
- `src/protected-pages.tsx:25`: `EditorialPageCopy` has no `key`, so events copy is served on datasets.html.
- `src/clerk-provider.tsx:67`: the context value is not memoized, so the whole app re-renders.

**Fix:**
- Treat a refresh as background revalidation. Keep the last resolved access for the same `user.id`, and set `'checking'` only when there is no resolved value yet.
- Debounce focus and visibilitychange into one refresh.
- In page-copy, add a module-level cache keyed by page and state, as `view.tsx:178` already does, and move the throttle timestamp into a ref or module Map.
- Replace the ':' string with an `accountViewer(status, access)` helper.
- Add `key={key}` in `ProtectedPage`.
- Wrap the Provider value in `useMemo`.

### 2. CMS stored-content contracts that code changes silently break (HIGH)
**Why it's bad:** Published content is re-validated against the current definition. Fixed lists must keep their length, locked values must match, and any failure becomes a 503 (`server/content/handlers.ts:180`). The code comments tell maintainers to do the thing that breaks it.

**Where:**
- `src/learning/datasets/catalog.ts:1`: the header says "append to `datasets`". The list is `fixed: true` with locked id/field/level/tools, so appending fails `model.ts:270` and the published datasets page returns 503.
- `src/learning/datasets/tools.ts:2-3`: the comment is misleading, because stored content overrides these defaults.
- `src/content/defaults/researchers.ts:53`: `previousResearchSupportText` is both the frozen match key for the upgrade shim (`handlers.ts:118`) and the prefix of the live default.
- `catalog.ts:1000,1205,1239`: 'galaxy' tags on entries with no Galaxy steps. `tools` is locked, so fixing them needs an upgrade.
- `src/content/copy/dataset-entries.ts:14`: locked fields are typed `unknown`, which forces casts in `readers/datasets.tsx:137`.

**Fix:**
- Reconcile fixed lists by `id`: merge new built-in entries and take locked values from the definition. Otherwise, require a `validateStored` upgrade for every catalog change.
- Add a test that validates the last published snapshot against the new definition.
- Rewrite the catalog.ts and tools.ts header comments to describe the real workflow.
- Inline the current researchers text, and mark the legacy constant do-not-edit.
- Make `locked<T>()` generic.

**Note:** Several fixes in other themes also change the stored shape and need the same upgrade or default-fill path: the team grouping field, the 'All fields (' fragment, a legal `lastUpdated` field, and new home copy fields.

### 3. Multiple sources of truth for schedule, dates and deadlines (HIGH/MED)
**Why it's bad:** The same fact lives in 3 to 20 places, so one edit leaves the others stale. Some of these copies are gate logic, not just copy.

**Where:**
- `src/schedule-details.ts:8-38`: the Appwrite feed is patched by `alignOpeningTimes`, `ensureKeynote` and `scheduleLocation` so it looks like the CMS data. The keynote rows are duplicated at lines 23-25 and 30-32, and again in `copy/schedule.ts:27-34`.
- `src/registration-status.ts:3`: the cutoff instant `'2026-12-12T05:00:00Z'` is separate from `studentRegistrationDeadline`.
- The deadline sentence appears three times: `student-signup.tsx:20`, `account.tsx:47`, `schedule.tsx:60`.
- `schools.tsx:38-40` and the `copy/about.ts` prose hold static checkpoint dates, while Schedule derives them from the researchers timeline.
- `readers/participant-help.tsx:20` hard-codes the date, so accepted users see it twice on the Account page. The same prefix is glued onto CMS text in `about.tsx:88` and `schools.tsx:38`.
- About 20 hand-typed 'April 25(th), 2027' strings in copy defaults, plus the `site.tsx:125` footer.
- `src/legal-page.tsx:15`: one hard-coded 'Last updated' date for both Privacy and Terms, while `privacy.ts:140` and `terms.ts:95` promise to revise it.

**Fix:**
- Retire the Appwrite feed (the CMS is the documented source), or at minimum export one `openingRows` constant used everywhere.
- Add `closesAt` to `studentRegistrationDeadline` and derive the gate from it.
- Add `symposiumDate` and checkpoint constants to `schedule-details.ts`.
- Create one `<RegistrationDeadline/>` and one `<ResearchQuestionDeadline/>` component.
- Have Schools and About read the researchers timeline.
- Give `LegalPage` a per-page date. Deriving it from `publishedAt` avoids a schema change.

### 4. Server trust boundary and error handling (MED)
**Why it's bad:** A policy is enforced only on the client, failures disappear without a trace, and some error states are reported wrongly.

**Where:**
- `src/clerk-provider.tsx:27` with `api/access.ts:7`: every status check is a POST, and POST runs enroll. The side-effect-free GET handler is never called. `server/orgs/service.ts:187` and `server/clerk.ts` have no deadline check, so accounts created after the cutoff still take Pending pool seats.
- No `console.error` anywhere in server/, api/ or middleware.ts. Catch-all 503s discard the error: `content/handlers.ts:315`, `orgs/handlers.ts:89`, `access.ts:28/42/52/67`, `participant-folders.ts:94`, `api/team-admin.ts:14`.
- `src/clerk-provider.tsx:86`: `AuthErrorBoundary` wraps the whole app and its fallback re-renders the same children. Any page bug shows as "Sign-in unavailable", and a repeat throw blanks the page. It never logs or resets.
- `AbortSignal.any` throws on Safari before 17.4: `pages/schedule.tsx:40` (uncaught inside `useEffect`), `content/api.ts:15`, `admin-api.ts:19`, `clerk-provider.tsx:48`.
- `src/admin-api.ts:22`: calls `json()` before checking the status, so a gateway 502 is reported as "check your connection". HTTP 202 is used as an error status.
- `content-editor.tsx:169`: `.catch(()=>{})` swallows 401/403.
- `server/access.ts:52`: the public /register page gets a JSON 503 when configuration is incomplete.
- `server/access.ts:66`: hard-codes 'pending' and ignores 'unassigned'.
- `api/team-admin.ts:14` and the content handlers map the same configuration error to different states.
- `server/content/runtime.ts:12`: the `env` parameter is only partly honored.
- `scripts/org-bootstrap.mjs:26`: a bare catch prints that nothing changed, even after a partial `--apply`.

**Fix:**
- Use GET for status and POST only for an explicit action. The server should reject enrollment after `closesAt` with a distinct `'registration-closed'` state.
- Add a `logUnexpected(scope, error)` helper and call it in every top-level catch.
- Scope the error boundary to Clerk, and add a separate app-level boundary that logs.
- Add a shared `withTimeout(signal, ms)` helper with a setTimeout fallback (the pattern `navigation.ts:38` already uses).
- Parse defensively in `adminRequest`, route 401/403 through `denied()`, fail open on /register, and return `value.access ?? 'signed-out'`.

### 5. Behavior keyed on editable display text (MED)
**Why it's bad:** An editor's copy change silently changes logic or styling.

**Where:**
- `content/view.tsx:86`: the closed-registration override applies when `entry.title === 'Student Registration Opens'`.
- `pages/team.tsx:5-6` with `copy/team.ts:3`: mentors and associates are split by an exact match on the free-text role.
- `site.tsx:151` with `home-entries.ts:8`: styling depends on `fact.label==='Where'`.
- `styles.css:55`: `img[src$="luke-wang.jpg"]`.
- `site.tsx:125`: the footer filters on the group label 'Participate'.
- `site.tsx:146`: the srcSet is used only when the value equals the initial value.

**Fix:** Key on position, ids or dedicated flag fields. The minimum fix is a `trim().toLowerCase()` comparison. New fields need stored-content upgrades (theme 2).

### 6. Visitor-facing copy hard-coded beside CMS fields (MED)
**Why it's bad:** The CMS is the documented editing surface. Registration closed on 2026-12-12, so the hard-coded "closed" branches are now the only text visitors see, and the CMS "open" fields are effectively dead.

**Where:**
- Closed branches: `schools.tsx:15,16,34,36,48`, `faq.tsx:62`, `student-signup.tsx:13`, `account.tsx:45`.
- Home page: `site.tsx:160,162,166,186`.
- `about.tsx:145`: the `registerInterest` field is defined but never read.
- `registration-eligibility.tsx:11-27`: the whole closed-registration flow, including the presenter form URL at line 25, which sits outside `urls.ts`.
- `schedule.tsx:56-73`; `readers/datasets.tsx:121,196-207`; `readers/events.tsx:19` (speaker name in an aria-label).
- `accept-invitation.tsx:12`, `application-progress.tsx:59`, `team.tsx:101`, `register.tsx:26`.
- Footer facts in `site.tsx:125`; `admin.tsx:16` `label()` instead of `editorial.addOrInvite`.
- Sentence fragments: `copy/datasets.ts:60` holds 'All fields (' and JSX closes it at `readers/datasets.tsx:239`; also `copy/datasets.ts:8-9`.
- Stale editor labels: `copy/events.ts:10,21,35`, `accepted-account.ts:3,15`, `privacy.ts:53/95/97/103`.

**Fix:**
- Add new keys only, never rename frozen ones, and default-fill them on load, because `usePageCopy` merges only shallowly.
- Move `presenterForm` into `content/urls.ts`.
- Relabel the stale fields; labels are not storage keys.
- Alternatively, delete the open branches once the cycle is over.

### 7. Duplicated rules and helpers that have already drifted (MED)
**Why it's bad:** The parallel copies already disagree with each other.

**Where:**
- **Server HTTP:**
  - The CSRF origin check is pasted into `access.ts:32`, `orgs/handlers.ts:43` and `content/handlers.ts:228`. The JSON content-type check is pasted into the last two.
  - The four response helpers differ on `nosniff`, `Allow` and the 405 body.
  - Query validation is done three different ways (`orgs/handlers.ts:54,58`, `content/handlers.ts:222`).
- **Coupled magic numbers:**
  - Seat limit 20 appears in `service.ts:59,75`, `orgs/clerk.ts:49` and `bootstrap.ts:12`. Changing one breaks pool recovery.
  - Ceiling 100, page size 25 (`service.ts:28-30` and `admin.tsx:28`), batch size 4, and the '120 seconds' lease (`store.ts:20,24`).
- **Who sees what:**
  - `ArrowLink` (`site.tsx:19`) contradicts `siteNavigation` (`site-navigation.ts:10`).
  - `LearningLink` (`auth.tsx:50`) applies a third rule and the search filter (`site.tsx:76`) a fourth.
  - The Register button is computed three times (`site.tsx:92,101,125`).
  - `primaryNavOrder` and the label override live outside site-navigation (`site.tsx:23,30`).
- **Content refresh:** `page-copy.tsx:61` and `view.tsx:180-211` each implement it, and only one has the cache.
- **Admin:** the same fetch chain is copied four times (`admin.tsx:53,105-111,171,205`).
- **Limits:**
  - Editor list maximums 40/12/30 (`editor-fields.tsx:245,323,329,343,358`) duplicate `model.ts:190,211,226`.
  - The text limit (`editor-fields.tsx:491`) duplicates `model.ts:264`.
  - The URL length (`urls.ts:14`) duplicates `model.ts:13`.
  - The folder-link validator (`folder-link.ts:6`) disagrees with the `urls.ts` validator.
- **Build:** the protected-module list appears three times in `vite.config.ts:44,63,66-67` (plus `access-policy.ts`), and all copies still name the deleted datascience page.
- **Smaller copies:**
  - Server: production check (`service.ts:34` / `bootstrap.ts:6`), Clerk pagination (`clerk.ts:10`), reservation count (`service.ts:87,206`).
  - Client: plain-click check (`navigation.ts:9,67`, `content-editor.tsx:110`), error-to-message pattern four times (`content-editor.tsx:98…`), `displayName`, hint strings, the `words` helper.
  - Data and constants: search-data.json vs seo.config.json (the datasets entry has drifted), brand tokens (`clerk-provider.tsx:88`), hCaptcha sitekey (`page-controls.tsx:76,123`), `registrationUrl` (`researchers.ts:10`), `eventPosterPath` (`copy/events.ts:27-31`), co-heads (`home-entries.ts:31` vs `team.ts`), the QA fixtures.

**Fix:**
- Add `server/http.ts` with `privateJson`, `assertSameOrigin`, `assertJson` and `assertQueryKeys`.
- Put named constants in `server/orgs/types.ts`.
- Add one `gatedLink()` and one `canSee()` helper in `site-navigation.ts`, used by ArrowLink, LearningLink, search and the footer.
- Extract a `useContentRefresh` hook, an `<EditLink>` component and a `useAdminQuery<T>` hook.
- Export the editor limits through `contentLimits`.
- Drive all the vite checks from one protected-module array.
- Generate the search index from seo.config.json.

### 8. Accessibility regressions (MED, small)
**Where:**
- `styles.css:110`: the Pause/Play button on the hero carousel, which rotates every 8 s, is hidden with `display:none`. That fails WCAG 2.2.2; pausing on hover or focus only partly mitigates it.
- `site.tsx:19-20`: replacing `children` drops the sr-only "about {title}" suffix, so several links get identical names.
- `team.tsx:74`: `role=img` plus a hard-coded aria-label makes the portrait announce twice.
- `editor-fields.tsx:440`: the error summary lists only 20 issues while the heading states the full count.

**Fix:** Show the control (or stop rendering it), keep the caller's sr-only suffix, remove the wrapper role, and add "…and N more".

### 9. Navigation and history hacks (MED)
**Where:**
- `navigation.ts:22`: `replaceState` runs on every animation frame. Safari throws SecurityError after about 100 calls, and a throw inside `navigate` (line 52) forces a full page reload.
- `navigation.ts:33`: a cancelled Back/Forward pushes a duplicate entry and wipes the forward history.
- `navigation-app.tsx:10,15,18` and `protected-pages.tsx:9`: synthetic hashchange and scroll events act as a message bus, and NavigationApp reaches into Header's DOM.
- `admin.tsx:228-236`: a force-update counter.
- `content-editor.tsx:44-47`: a URL-to-state effect that skips the unsaved-changes confirm.

**Fix:**
- Debounce scroll memory, or write it on pagehide and before pushState.
- Track a history index and call `history.go(delta)` on cancel.
- Export `revealHash()` and call it directly.
- Use `useSyncExternalStore` subscribed to hashchange only.
- Use a lazy `useState` initializer.

### 10. Build, deploy and test wiring gaps (MED)
**Where:**
- `vercel.json:36-44`: the python and rstudio redirects are still temporary.
- `vercel.json`: no rule for /projects.html, so old links now 404.
- `scripts/content.test.mjs:21` and `org-store.test.mjs:9`: pglite is not installed, so the SQL tests skip silently, including the only check on the `page_key IN (...)` allowlist.
- `package.json:13`:
  - website-ux and update-seo tests are not wired into any script.
  - There is no aggregate `test` script, and the build never runs `seo --check`.
  - `org-ui.test.mjs` is one try block, so the first failure hides the rest.
- `scripts/org-api.test.mjs:8`: loads `server/drive`, so deleting Drive breaks `test:org-admin`. Remove it together with:
  - `participant-drive-fixture.mjs`, `authorize-google-drive.mjs` and `participant-folders.sql`
  - the `authorize:drive` script and the google-auth-library dependency
  - the references in `docs/participant-folders.md`
- `tsconfig.json:22`: scripts/ is not type-checked, which lets `as any` through at `org-browser-entry.tsx:20`.
- `package.json:30`: build tools are in `dependencies`, and `check` is just an alias.
- Minor: `seo.config.json:157,291,298`, `prerender.mjs:20-32`, `vite.config.ts:17`.

**Fix:**
- Make the redirects permanent and add /projects.html, then loop the redirect test over every retired route.
- Add pglite as a devDependency.
- Add `test`, `test:seo` and `test:ux` scripts, and run the SEO check in `build`.
- Remove the Drive leftovers in one change.
- Include scripts/ in tsconfig.

### 11. One-line JSX walls and chained ternaries (MED, readability)
**Why it's bad:** Whole components sit on single 300 to 1500 character lines, and 4- to 6-level ternaries hide what are really state machines. There are also leftovers from the HTML-to-JSX conversion, such as `" "` concatenation, `className={"x"}` and `{"1"}`.

**Where:**
- `site.tsx:125,194,197,200,204`
- `content-editor.tsx:92,296,309,321,325`
- `page-controls.tsx:20,120,125`
- `admin.tsx:84,86,87,271`
- `auth.tsx:56-58`
- `about.tsx:5,20-21,78,110`, and the same pattern in other pages
- `register.tsx:4,7,26`, `events.tsx:12-20`, `accept-invitation.tsx:12`
- `server/orgs/service.ts:173,178,183,210`, `orgs/clerk.ts:21`, `orgs/runtime.ts:10`
- `urls.ts:30`, `model.ts:283`, `editorial-preview.tsx:32`, `page-copy.tsx:93`
- `update-seo.mjs:63`
- `orgs/handlers.ts:63`: a silent switch fall-through

**Fix:**
- Run Prettier over these files.
- Move lookup maps (`capacityText`, `audienceLabels`, `statusText`) to module level.
- Use early-return subcomponents.
- Replace the nine setState calls at `content-editor.tsx:92` with one reset helper or reducer.
- Give long conditions named predicates, and add an explicit throw at `orgs/handlers.ts:63`.

### 12. Dead code and stale CSS (MED/LOW)
**Where:**
- `styles.css:79-106`, plus parts of 27-28, 40, 53, 65-66, 69, 74, 119, 123 and 125-131: about 40 unused class families (course-\*, guidance-\*, story-\*, track-\*, module__\*).
- `styles.css:47,48,164`: overridden by the 1279px breakpoint at line 177.
- `styles.css:61-72,108-124`: layered redefinitions with conflicting values (body three times, .button, .page-heading, .field-picker).
- `styles.css:5,213`: duplicate and undefined tokens (`--red`, `--harkness`, raw hex values).
- `schedule.tsx:93`: `#session-info-grid` outranks `.columns-4`, so the conditional class does nothing.
- `site.tsx:53`: sets `data-theme`, which nothing reads.
- `access-policy.ts:1`: `learningPages` / `isLearningPage`.
- `model.ts:14,115`: a pointless alias and an empty section banner.
- `orgs/handlers.ts:27`: exports used only inside the file.
- `clerk-config.ts:12`: returns `secretKey`, which no caller uses.
- `page-controls.tsx:123`: `data-sitekey` is ignored with `render=explicit`.
- `editor-fields.tsx:402`: lesson-template remnants. Derive the template union from `contentPages` so the compiler flags leftovers.
- `faq.tsx:25-72`: unreferenced ids.
- Done in the batch A follow-up: the CSS left behind by the retired lesson template and pages (`.lesson-block`, `.lesson-text`, `.lesson-intro`, `.lesson-contents`, `.poster-pair*`, `.content-code`, `.content-check`, `.content-section-type(s)`, `.layout-python`, `.layout-rstudio`, `.layout-opensource`) has been deleted. Line numbers above for `styles.css` may have shifted by a few lines.

**Fix:** Delete them, using PurgeCSS in report mode to confirm the CSS, and collapse each selector into a single block.

### 13. Type-safety holes (LOW)
**Where:**
- `orgs/store.ts:16,37`: `as Pool`, `as Operation`.
- `orgs/clerk.ts:35`: `publicUserData!` four times.
- `content/handlers.ts:285,294,305`: `userId!`; line 246 types `teamAccess` as `string|boolean|null`.
- `content-editor.tsx:33` (`as EditorialPage`) and `:172` (server issues cast unchecked).
- `model.ts:179` (`{} as T`) and `:283`; `view.tsx:175`.
- `protected-pages.tsx:22`: two page registries with an unchecked lookup.
- `pages.ts:1`: page groups are not tied to page keys.
- `admin.tsx:12-15`: response types hand-declared on the client.
- `orgs/runtime.ts:11`: `ids[0]!`.

**Fix:** Row parsers, `flatMap` narrowing, a single narrowing of `userId` after the auth block, type guards, `satisfies Record<…>`, and shared row types exported from `server/orgs/types.ts`.

### 14. React state anti-patterns (LOW)
**Where:**
- `editor-fields.tsx:200,239`: index keys on reorderable lists, so `touched` follows the position, not the item. Line 147 copies a derived flag through an effect; line 135 has a select without `?? ''`.
- `content-editor.tsx:101`: the load effect depends on the identity of the parent's callback and wipes the draft if it changes. Line 143 puts expressions in the deps array; line 259 wraps a mutable `let` around a closure.
- CMS strings used as keys: `readers/datasets.tsx:43,80,82,117,124`, `team.tsx:10`.
- `page-controls.tsx:8`: free-form string state that never resets.

**Fix:** Stable client-only ids kept in a ref (never saved), a ref for `onDenied`, explicit dependency variables, and a task runner that returns its value.

### 15. Redundant server work (LOW)
**Where:**
- `orgs/service.ts:44`: about 8 Clerk calls per admin write. Runtimes and clients are rebuilt on every call (`clerk.ts:7,21`, `content/runtime.ts:20`).
- `service.ts:144-149`: memberships fetched twice in a row, and the user refetched.
- `content/handlers.ts:293`: the full `editView` is built just to read `.live`.
- `middleware.ts:11`, `api/access.ts:6`, `api/team-admin.ts`: handlers rebuilt per request.

**Fix:** Memoize `production()` and `organizationRuntime()`, but keep the `isTeam` re-check inside `write()`. Add a `liveContent()` helper and hoist the handlers to module scope.

---

## Top 15 individual fixes, in priority order

1. `src/clerk-provider.tsx:63` (with :26, :44) — every tab focus resets access to 'checking', which unmounts AdminWorkspace and ContentEditor and loses unsaved edits — keep the last resolved access while revalidating, and debounce focus and visibility into one refresh.
2. `src/content/page-copy.tsx:91` — published copy is replaced by the built-in defaults on every focus on account, team and accepted pages — add a module-level cache keyed by page and state, and move the throttle timestamp out of the effect.
3. `src/learning/datasets/catalog.ts:1` — the documented "append a dataset" workflow makes the published datasets page return 503 — reconcile fixed lists by id, or ship a validateStored upgrade plus a published-snapshot test, and fix the header comment.
4. `src/schedule-details.ts:8` — two schedule sources, with code patching the Appwrite feed to look like the CMS and the keynote rows copied three times — retire the feed, or at least share one `openingRows` constant.
5. `src/clerk-provider.tsx:27` + `server/orgs/service.ts:187` — the status check is a POST that enrolls users, and the server never checks the cutoff, so post-deadline accounts use Pending seats — use GET for status, and reject enrollment after `closesAt` on the server.
6. `server/content/handlers.ts:315` (and every catch-all in server/ and api/) — unexpected errors are discarded with no logging — add `logUnexpected(scope, error)` before each 503.
7. `src/clerk-provider.tsx:86` — the auth error boundary wraps the whole app and re-renders the same children, so a page bug shows as "Sign-in unavailable" and can blank the page — scope it to Clerk and add an app-level boundary that logs.
8. `src/pages/schedule.tsx:40` (also `content/api.ts:15`, `admin-api.ts:19`, `clerk-provider.tsx:48`) — `AbortSignal.any` throws on Safari before 17.4 — add a shared `withTimeout()` helper with a setTimeout fallback.
9. `src/protected-pages.tsx:25` — `EditorialPageCopy` has no `key`, so events copy is served on datasets.html — add `key={key}`.
10. `src/navigation.ts:22` — `replaceState` runs every animation frame, so Safari throws and the page falls back to a full reload — debounce it, or write on pagehide and before pushState.
11. `src/styles.css:110` — the auto-rotating hero carousel's Pause/Play control is hidden (WCAG 2.2.2) — remove the `display:none` and restyle the button.
12. `src/admin-api.ts:22` — the body is parsed as JSON before the status check, so 502s show as connection errors and the status is lost — parse defensively and throw `AdminRequestError` based on the status.
13. `src/registration-status.ts:3` — the cutoff instant is defined separately from the displayed deadline — add `closesAt` to `studentRegistrationDeadline` and derive the gate (and the server check in #5) from it.
14. `vercel.json:36-44` — /projects.html returns 404 and the python/rstudio redirects are temporary — add a permanent /projects.html redirect, set `permanent: true` on both, and test every retired route.
15. `server/orgs/service.ts:59` — the seat limit 20 is a magic number in four files and must match for pool recovery to work — define `POOL_SEAT_LIMIT` and the other constants in `server/orgs/types.ts`.

Next tier, just below the cut: `src/content/view.tsx:86` (override keyed on a CMS title), `src/content/defaults/researchers.ts:53` (shim key used as the live default), `scripts/content.test.mjs:21` (pglite missing, SQL tests skip), `src/site.tsx:19` (conflicting link gating), `src/legal-page.tsx:15` (stale legal date), `scripts/org-api.test.mjs:8` (Drive removal will break tests).

---

## Verification caveats

Nothing is outright unverified. The verifier partly refuted or changed the fix for these:

- **`src/content/model.ts:283`:** the raw value never escapes to a caller. Only the nested ternary and a loose generic remain, so it is low severity.
- **`server/content/handlers.ts:246`:** the catch is deliberate, because `isTeam` throws when pools are disabled. Add a comment rather than removing it.
- **`server/content/handlers.ts:293`:** not a real bug, since the cached feed matches the edit view by design. It is a cleanup only.
- **`server/orgs/service.ts:44`:** do not drop the `isTeam` re-check inside `write()`; it is defense in depth on a privileged path.
- **`src/clerk-provider.tsx:27`:** users are enrolled only while 'unassigned'. Later refreshes repeat the work but do not re-enroll anyone.
- **`src/folder-link.ts:6`:** http support is intentional. Requiring https is only safe at write time, because `validFolderLink` also runs on read and would hide stored http links.
- **`src/content/copy/events.ts:27`:** the reader-side `?preview=1` change does nothing without changing `server/access.ts:59`, and that change would widen a protected-asset exception. Only use the shared constant.
- **`catalog.ts:1000`:** the Galaxy half holds. Only 4 code-tagged entries lack R/Python instructions; the cited airway/gtex/gdc examples are fine.
- **`src/schedule-feed.ts:11`:** `total !== length` is deliberate. Only the unreachable `> 100` check is a nit.
- **`src/pages/admin.tsx:228`:** ignoring popstate is deliberate. A `useSyncExternalStore` replacement must subscribe to hashchange only.
- **`src/application-progress.tsx:59`:** drop the localStorage-key part of the fix, because that key is FROZEN.
- **`src/pages/register.tsx:25`:** unreachable while registration is closed.
- **`src/pages/team.tsx:34`:** `memberGrid` is not a drop-in replacement; a LeaderCard needs profile-item arrays.
- **`src/pages/faq.tsx:70-72`:** these ids are likely landing spots for old inbound links. Check before removing them.
- **`src/content/editorial-preview.tsx:31-32`:** the extra `teamAccess` suggestion was not verified, and `satisfies` adds little.
- **`src/styles.css:15`:** `.footer-wordmark` font-size still sets the line box, so only font-family and letter-spacing are dead.
- **`server/participant-folders.ts:92`:** keep the validation in the handler and remove it from `getLink`.
- **`server/clerk.ts:10`:** the `pages()` rewrite loses an early exit, which is negligible.
- **Fixes that change the stored content shape** and therefore need a `validateStored` upgrade or default-fill:
  - `copy/team.ts:3`: a new grouping field.
  - `copy/datasets.ts:60`: published content still holds 'All fields ('.
  - `privacy.ts:140`: a `lastUpdated` field. Deriving the date from `publishedAt` avoids this.
  - `site.tsx:160`: new home copy fields need a default-fill.
  - `about.tsx:145`: published content may still say 'Register Your Interest'.
