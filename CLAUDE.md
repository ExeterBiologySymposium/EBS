# Project: Exeter Biology Symposium (EBS)

## About
Student-run, free research symposium for middle and high school students, run by the Genetics and Biotech Club. The event is on April 25, 2027. The site combines public marketing and registration pages, Clerk accounts, member-only learning pages, and a Team admin area with a website content editor.

## Stack and hosting
- **Frontend**: React 19 + TypeScript, Vite 8, Tailwind CSS 4 plus global `src/styles.css`, lucide-react, motion/react.
- **Hosting**: Vercel. The static multi-page app (prerendered HTML in `dist/`) plus serverless functions in `api/` (`access`, `page-content`, `participant-folder`, `roster-import`, `team-admin`) and an access gate in `middleware.ts`. `vercel.json` holds the security headers and the permanent redirects; `.vercelignore` keeps `api/**/*.test.ts` out of deploys.
- **Auth**: Clerk. Three organizations: **Pending** (new signed-in accounts), **Accepted** (approved participants) and **Team** (EBS staff/admins). Org pools and rollover are in `server/orgs/`; see `docs/organization-admin.md` and `docs/member-access.md`.
- **Database**: Neon Postgres (`server/database.ts`), used for org pools/registry, website content and the private participant roster. Schemas are in `scripts/sql/*.sql`; `server/migrations.ts` applies `organization-pools.sql`, `page-content.sql` and `migrations/003_participant_roster.sql` in that order and records them in `ebs_schema_migrations`.
- **Theme**: light only (`color-scheme: light` in `styles.css`). No dark mode toggle.
- **Package manager**: npm. Build-only tools are devDependencies (Vercel installs them for builds).

## Layout
```
api/                 Vercel functions (thin wrappers over server/)
server/              access checks, Clerk, Neon, HTTP helpers (server/http.ts),
  content/           content API: handlers, store, runtime, member-page defaults
  orgs/              Pending/Accepted/Team org pools, admin handlers, bootstrap
  roster/            Non-Exeter participant roster: tracker import, planning, store
middleware.ts        protects member pages, retired paths and protected assets
src/
  pages/             one component per route; page-routes.tsx maps routes to components
  site.tsx           app shell: header, footer, client-side search (search-data.json)
  content/           content model, copy definitions (copy/*.ts), readers, editor fields
  learning/datasets/ dataset library content (member-only; never import from public pages)
  access-policy.ts   member pages, protected paths, retired-path rules (shared with middleware)
scripts/             build, SEO, fixtures and the *.test.mjs suites
docs/                team documentation (see below)
```

## Routes
`seo.config.json` (`pages`) is the single list of 18 routes; `vite.config.ts` and `scripts/prerender.mjs` both read it, and `npm run seo:update` (`scripts/update-seo.mjs`) regenerates the root HTML shells, `sitemap.xml` and `robots.txt` from it.
- **Public (13)**: index, about, team, schedule, schools, researchers, judges, student-signup, register, faq, contact, terms, privacy.
- **Private / noindex (5)**: account, admin, accept-invitation, and the Accepted-only member pages **datasets** and **events**.
- **Retired**: resources, datascience, python, rstudio, opensource, projects. They redirect permanently to `/account.html` (`vercel.json`) and stay covered by `isProtectedPath`/`isRetiredReaderPath`. Do not reintroduce them.
- Adding or removing a page: update `seo.config.json`, run `npm run seo:update`, add the component to `src/page-routes.tsx` (or `src/protected-pages.tsx` for member pages), and update `src/search-data.json`.

## Member pages and protected assets
- Member-only code (datasets, events, accepted-account, research-document and everything in `src/learning/`) is split into chunks under `protected-assets/` by the `protectedChunks` list in `vite.config.ts`. The build fails if any of it leaks into a public chunk.
- `middleware.ts` serves `protected-assets/`, `/guides/**`, `/enzyme_activity.csv` and member pages only to Accepted members. Keep its auth semantics and `isProtectedPath` coverage as they are, including the retired paths.

## Website content editor (EBS administration → Website content)
Team members edit page copy in `admin.html?view=content` (`src/content-editor.tsx`). Definitions are in `src/content/copy/*.ts` and `src/content/model.ts`. Public defaults are in `src/content/defaults/`; member-page defaults are server-only (`server/content/defaults.ts`). See `docs/website-content.md`.

**FROZEN storage rules.** Published content is stored in Neon and re-validated strictly against the current definitions, so a mismatch returns 503:
- Do not rename, add or remove field keys, or change their nesting, in `src/content/copy/*.ts` definitions or their defaults. Labels (the first, human-readable argument) may change.
- Do not change `CONTENT_SCHEMA_VERSION`, the remaining page keys, or the `page_key` CHECK list in `scripts/sql/page-content.sql`. Keep every `scripts/sql/*.sql` file.
- Keep every upgrade shim in `validateStored` (`server/content/handlers.ts`), including `previousResearchSupportText` and the `isRetiredReaderLink`/`isRetiredReaderPath` logic.
- `fixed: true` lists with locked values (for example the dataset catalog) cannot simply be appended to. A change needs a `validateStored` upgrade.
- Other frozen keys: localStorage `ebs:student-application:2027:*`, Clerk metadata `ebsResearchFolderUrl`, the org registry/operation JSON shapes, and the `EBS_DRIVE_DATABASE_URL` env fallback.
- Keep the response body shape and status codes of every HTTP endpoint.

## Commands
- `npm run dev`: Vite dev server (port 5173).
- `npm run build`: typecheck, `update-seo --check`, vite build, prerender.
- `npm test`: every suite: `test:org-admin` (incl. org UI), `test:content`, `test:datasets`, `test:server`, `test:api`, `test:tsx`, `test:seo`, `test:ux`.
- `npm run check`: typecheck + `npm test` + SEO check. Run it before every PR.
- SQL tests run against `@electric-sql/pglite` (a devDependency). A skipped SQL test is not database verification.
- `npm run orgs:bootstrap`: reviewed one-off org-pool setup (see `docs/organization-admin.md`).
- `npm run db:migrate` and `npm run roster:tracker`: operator tools for the production roster database, holding real student data. Both only preview unless given `--apply`. Follow `docs/non-exeter-roster.md`; do not run them as part of ordinary development.
- Run `npm run test:org-admin` after changing participant approval, and `npm run test:content` after changing the content model or copy.

## Conventions
- Functional React components and hooks. Full TypeScript, with no `any`.
- Accessibility: semantic HTML, ARIA labels, keyboard support and `prefers-reduced-motion`.
- Responsive `<picture>`/`srcSet` for large images. Do not touch `public/` assets without a reason.
- Keep private form data, Clerk/Neon credentials and student details out of the repository.
- Student registration: staff review private form responses, approve each verified account in Participants (Accepted), and send welcomes from the EBS inbox (`docs/student-registration.md`).

## Docs index (`docs/`)
- `member-access.md`: Accepted/Team access, approving participants, org IDs.
- `organization-admin.md`: org pools, rollover, bootstrap and admin API.
- `website-content.md`: content editor, storage and deployment checks.
- `dataset-library.md`: dataset library content and catalog rules.
- `participant-folders.md`: per-participant research document links.
- `student-registration.md`: registration review and approval workflow.
- `non-exeter-roster.md`: roster capture, migration and import procedure for operators.
- `reviews/`: code review reports (for example `2026-12-13-bad-code-sweep.md`).

Contact: exeterbiosymposium@gmail.com
