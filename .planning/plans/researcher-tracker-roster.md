# Codex runbook for Non-Exeter registration and Neon updates

Revised December 13, 2026 · [Post-mortem](../../docs/reviews/2026-12-13-non-exeter-roster.md) · [Field rules and acceptance criteria](../specs/researcher-tracker-roster.md)

**Implemented locally.** See the [operator guide](../../docs/non-exeter-roster.md) for the capture format and live-use prerequisites. The production migration and import remain separate operations.

## 1. Start with the right source

For a new registration, verify the private form and account under the [registration policy](../../docs/student-registration.md). From midnight December 12, 2026 in America/New_York, require the school confirmation even if the student used a saved link. Keep presenter-only applications separate. Use the existing Team approval process when authorized. An invitation does not establish acceptance.

For this workflow, move the tracker check ahead of document creation and welcome sending. For a supplied new batch, reconcile each reviewed applicant against the Non-Exeter tab. Report a missing row as an intake exception. Add it only under explicit intake authorization, then reread and match. The importer cannot add rows. For an existing batch, start directly from the tab. No other sheet, profile, monitor or Clerk-wide list can add a participant.

1. Confirm the pinned workbook, tab name **Non-Exeter** and numeric sheet ID against protected configuration. Fetch live bounds and headers. Accept the known spelling `Reseacher`. Resolve the assignment Mentor between Email and Document Link. Ignore the later summary Mentor column. Stop on ambiguous layout.
2. Read all populated source rows for duplicate detection even when only a subset is selected. Read native chips, hyperlinks, rich text and plain values. Accept a formula link only when the destination is unambiguous without executing it. Preserve display names, diacritics, meaningful capitalization and full URL fragments. Do not use row numbers as identities. Exclude notes, research content and check dates from the change set.
3. Trim and lowercase email without modifying aliases or correcting typos. Hold missing, repeated or conflicting addresses and known Academy students. “Exeter Vicinity” alone is a location. Match selected addresses using the exact verified lookup in `server/orgs/clerk.ts`, corroborate the name and reject two rows resolving to one user. Include verified secondary addresses in duplicate checks against the whole tab. Check the whole tab and instance for reused document IDs without exporting other students' records.
4. Report every selected row once as held, candidate, changed or unchanged. Track field-specific holds separately. When the database schema is absent, report candidates only and stop before any write. Missing or deleted source rows never clear data.

## 2. Build the narrow importer after approval

Claude's original files are in the local `.claude/worktrees/adoring-golick-e38b94/docs/superpowers/` directory under `specs/2026-12-13-participant-roster-design.md` and `plans/2026-12-13-participant-roster.md`. Recheck the selected Git revision and any Claude work before building. Local main at `3ccd9f6` lacks `server/database.ts` and `npm test`. The inspected `origin/main` at `95a09d8` includes both. Start from a reviewed base with those prerequisites and preserve unrelated changes.

| Claude task | Work required |
| --- | --- |
| 1 and 2 | Reuse the versioned runner and roster store if present. Otherwise implement them first. Adopt the existing organization and content migrations idempotently, then add migration 003 for participants keyed by instance and user, invites and append-only events. Leave invites unused. Preserve the old folder mappings. Keep the migration command separate from imports. |
| 8 | Add the scoped planner in `server/roster/tracker.ts` and operator command in `scripts/roster-tracker.mjs`. Reuse the Clerk gateway, production instance checks, registered organization IDs and parameterized database helper. Do not invoke the unrestricted backfill. |
| 9 | Document the Non-Exeter intake order and handoff from `ebs-onboard-researchers` in `docs/student-registration.md`. Preserve the existing manual bulk link tool. |
| 3–7 and 10 | Outside this rollout. Leave access, screens, Team actions, invites, pool code and `EBS_ROSTER_MODE` unchanged. |

Use an authorized private operator environment. Pin project, branch, database, schema version and Clerk instance independently of the input. Resolve the operator from an authenticated session and check Team membership through the existing service. Verify the actual instance and database target at runtime. Reject missing checks, Preview credentials against production and identity claims supplied by the file. Audit imports as `system` with a run reference linked privately to the verified operator. A digest verifies intent and integrity but supplies no authority.

## 3. Keep two database operations separate

| Condition | Seed missing records | Enrich existing records |
| --- | --- | --- |
| Clerk authoritative, confirmed Accepted, no row | Insert only after validating route and application evidence. Read back the row and event. | Wait for a new preview after seeding. |
| Clerk authoritative, existing Accepted row | Skip. | Require current Accepted membership and matching identity. |
| Existing Pending, presenter, removed or disputed row, or Clerk-only Pending while Clerk decides access | Hold for Team review. | Hold. Never promote, restore or downgrade. |
| Neon already authoritative | Disabled. | Require an existing Accepted row and verified Clerk identity. Legacy membership cannot override Neon. |
| Unknown mode, wrong instance, incomplete membership lookup or stale evidence | Stop. | Stop. |

In Clerk-authoritative modes, inspect the matched user's memberships across all registered groups including rollover. Accepted wins over simultaneous Pending. Report cleanup separately. Never infer a route from location or assign the current time to historical approvals.

For enrichment compare each verified field group with its last tracker event and current database value. Equal values are no-ops. Fill blanks with no intervening manual clear. If only the tracker changed, preview that group. Preserve any later Team edit or clear, even if the value later changed back. Hold a first-run nonblank conflict. A missing baseline never authorizes an overwrite.

- **Mentor.** Resolve the email from the assignment chip or text against the verified directory. Compare available Contact details. Update the name and email together. A missing document need not block a verified mentor. A different student's Contact details block the whole identity.
- **Document.** Inspect folder children without choosing the first file. For a recognized Google redirect, extract one direct HTTPS Docs destination locally, reject nested redirects and verify its ID through Drive. Never fetch arbitrary tracker URLs. Verify the intended folder hierarchy, account, Contact and editor permissions. Hold PDFs, competing candidates and missing Contact evidence. Preserve existing documents, even where the tracker is blank. Resolve differences with Clerk's `ebsResearchFolderUrl` separately through Team bulk assignment. Neon alone will not update the current Account page.
- **Welcome.** Require verified event-specific Sent evidence and an attributable sender. Record the original time and sender together only when both fields are empty. Hold partial or disputed records. Never use Date onboarded, Last email, a draft or the registration update as proof. Preserve a private send hold whenever attribution is uncertain.

## 4. Run onboarding and recover interruptions

Codex uses the existing onboarding skill only for authorized stages. Reuse folders, documents, tracker chips and drafts. Verify Contact and both permissions after any authorized change. The importer has no Google write or send capability. A changed mentor or link never triggers another welcome.

For separately authorized sending, reconcile all draft pages, Sent, the private sending history and available Neon records by participant and onboarding event. Use a single sender. Any future concurrent sending system would also need an exclusive durable claim keyed by instance, user and event, shared across sending runs. Such a system is outside this import. A unique post-send database record alone cannot prevent two emails.

Persist the draft ID and sending intent in the private onboarding manifest before sending one message. Save the returned message ID immediately. Verify SENT, sender, recipient, mentor CC, event and link before continuing. A crash or timeout leaves the send unresolved. Search Sent and check the draft before any retry. If Gmail succeeded and Neon failed, retry only the missing database record from verified evidence. Keep a durable hold until resolved, even after temporary import files are discarded.

## 5. Preview, apply and recover

Codex collects live evidence through the connected tools. Use two private, separately collected manifests outside the repository with owner-only permissions. Each carries a capture reference and time, workbook and sheet identity, selected normalized identities, duplicate findings and the minimum field evidence. Keep raw message bodies, research text, secrets and unrelated users out of both. Store only temporary evidence references needed for verification.

Command interface shown for enrichment. Seed uses its own preview and digest.

```sh
npm run roster:tracker -- --phase enrich --manifest "$PREVIEW_INPUT" --report "$PREVIEW_REPORT"
npm run roster:tracker -- --phase enrich --manifest "$PREVIEW_INPUT" --refresh "$FRESH_INPUT" --report "$APPLY_REPORT" --confirm-database="$EBS_TRACKER_DATABASE" --apply --confirm-instance="$EBS_ORG_INSTANCE_ID" --confirm-plan="$REVIEWED_DIGEST"
```

1. Preview without writing. Show a private field-level diff, evidence and hold reasons. Print only aggregate counts and a digest. Bind the digest to the phase, target, selected users, evidence, expected versions and exact approved patches. Exclude row positions, capture times and irrelevant monitoring edits from the canonical comparison.
2. Immediately before apply, have Codex independently reread the tab, selected evidence and permissions. This is an operator check. A local command can compare two files but cannot authenticate a Google read from file contents alone. Require separate capture references and compare the current inputs in the same reviewed session. Deny unattended apply. Recheck Clerk and Neon live. Reject changed scope, new conflicts or any changed proposed patch and regenerate the preview. Stop if the independent read cannot be established.
3. Recheck each participant before writing. Use a guarded insert or conditional update with prior values, exact row version, instance, user and expected status. Allowlist only fields for the selected phase. Enforce document uniqueness at write time across all writers using the canonical Doc ID scoped to the instance. Check existing collisions before enabling the constraint. Commit the change and its before/after event atomically. A stale guard or event failure must leave no partial participant update.
4. Read back every changed row and event. Stop on uncertain writes, reconcile by run reference and regenerate the plan for outstanding rows. A second preview should show no remaining approved changes. Report holds separately. Google and Neon do not share a transaction. If source drift is detected after a commit, flag the affected row and stop.
5. Reverse mistaken enrichment only through a reviewed compensating patch when the imported value and version still match. Append another event. Escalate mistakes involving identity, status or welcome evidence to the Team. Never delete audit history or change access as a rollback.

## 6. Verification gates

- Write failing tests first in `server/roster/__tests__/tracker.test.ts`. Cover tab substitution, duplicate Mentor headers, aliases, two addresses for one user, out-of-scope identities, moved rows, new duplicates outside the batch, folder plus PDF, redirect, missing Contact, historical manual clear and changed permissions.
- With fake providers cover late applicants, invitations, overlapping memberships, existing Pending and removed rows, mode changes, a copied refresh file, unknown attribution, competing senders and a crash between Gmail and Neon. Assert zero mail, Drive, tracker or Clerk mutations by the importer.
- In PGlite exercise new and existing databases, dry-run purity, two concurrent assignments to one document, two welcome records, event failure, stale versions, wrong instance, interrupted batch recovery and an empty rerun. Run focused tests, aggregate tests, typecheck, build and diff checks on the verified base. Inspect generated assets for synthetic private markers.
- Rehearse migration and synthetic imports in isolation. Compare schemas and confirm legacy tables and access remain intact. Only with production authorization, preview and apply required migrations, regenerate the live preview, pilot one confirmed student, verify readback and no-op rerun, then apply the reviewed remainder.
