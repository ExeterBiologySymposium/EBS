# Non-Exeter onboarding and the EBS participant roster

December 13, 2026 · Revised after [post-mortem](../../docs/reviews/2026-12-13-non-exeter-roster.md) · [Implementation plan](../plans/researcher-tracker-roster.md)

## Outcome

After each Non-Exeter onboarding batch, Codex should be able to answer three questions. Which students have a verified EBS account and admission decision? Which mentor, research document or welcome records differ from Neon? Which changes can be applied safely and verified? The same process should reconcile past participants and subsequent corrections without repeating onboarding.

The only source is the verified Researcher tracker workbook's **Non-Exeter** tab. Include local students listed there as “Exeter Vicinity” unless other evidence indicates they attend the Academy. Geography alone cannot determine enrollment. Hold conflicting identities. Exclude every other tab, including derived profiles. Never scan all Clerk users as the starting roster.

Reuse Claude's December 13 participant roster schema, store and backfill rules for this subset. Its design and plan are untracked in the Claude worktree under `docs/superpowers/{specs,plans}/2026-12-13-participant-roster*.md`. No global backfill, access switch, pool retirement, UI change, automatic schedule, spreadsheet trigger, website Google credentials or server-sent mail. The new part is an operator-run bulk comparison and controlled update.

## Read-only findings

On December 13, the connected EBS Neon project on main had six public tables, including the legacy `ebs_participant_folders` and an organization registry with five ready Accepted and five ready Pending organizations. There was no `ebs_participants` table. The site currently checks Clerk membership and reads assigned links from private `ebsResearchFolderUrl` metadata. Preserve the folder mappings.

| Tracker source | Observed | Use |
| --- | --- | --- |
| Non-Exeter | 96 named rows, 94 distinct email addresses, 80 mentor assignments across 9 mapped addresses | 72 have email, mentor and distinct direct Google Doc targets. These are candidates for verification. |
| Remaining Non-Exeter rows | 3 blank links with a mentor, 2 folder links, 1 redirect, 16 without mentor or link, 2 without email | Review fields independently. A missing document need not block a verified mentor. |

The 24 exceptions describe link format and missing fields. **All 96 rows require verification.** A second read found the same values. One folder and the redirect exposed two more distinct Docs, giving 74 potential Doc targets. The other folder contained a research-plan PDF. Preserve existing work in every case. Folder and file checks covered the three indirect links only. No Clerk match, admission review or Gmail verification has been performed for this snapshot. Refresh at each run.

## What determines each field

| Destination | Evidence and update rule |
| --- | --- |
| `instance_id, user_id, email, name` | Use the pinned Clerk instance and verified profile. Match a trimmed, lowercased tracker email to exactly one verified account. Corroborate the name, preserve spelling, and hold discrepancies. Never join on a name, row number, email alias guess or document title alone. |
| `status, route, approved_at, approved_by` | Separate seed operation only. While Clerk decides access, confirm Accepted membership for the exact verified student. Require an absent roster row, reviewed application, supported route and any required school confirmation under the [registration policy](../../docs/student-registration.md). Hold unknown routes. Leave unknown approval history unset. Never update an existing status, route or approval fields from this workflow. |
| `mentor_name, mentor_email` | Read the assigned Mentor cell next to Email on Non-Exeter, currently D. Resolve the address from a person chip or text against the verified mentor directory. Check Contact when present. Update the pair together. The later Mentor column is a summary. |
| `research_document_url` | Resolve the actual target of Document Link, currently E. Verify the native Doc ID, intended student, Contact fields, parent hierarchy and effective editor access on folder and file. Preserve the verified HTTPS URL including tab and fragment. Indirect links require explicit resolution before use. A PDF, missing Contact or conflicting assignment goes to manual review. Leave the original work and tracker cell intact. |
| `welcome_sent_at, welcome_sent_by` | These fields mean the mentor onboarding welcome, subject `[Action needed] - Welcome to EBS` or a reviewed equivalent for that event. The separate `[Action Required] EBS Registration Update` never satisfies it. Use the original verified Sent timestamp and attributable Team sender together. When Sent is verified but only the mailbox is known, preserve evidence privately, report attribution pending and block resending. Never substitute the importer or current time. |
| `note` and research details | Team notes remain Team-edited. Exclude progress, deadlines, project topics, profile summaries, reminder history and free-text tracker notes. Keep those in Workspace. |

## Change policy

- Only enrich an existing Accepted participant in the correct instance. Seed and enrichment have independent previews. A newly seeded row must be read back before it is eligible for an enrichment preview. An unmatched student enters a review list. A Team member can approve or invite via Participants after review. A tracker entry cannot create an account, grant access, revoke access or restore a removed student.
- Compare each field group with the last verified import and the current roster. Equal values produce no operation. Fill verified gaps unless a prior manual clear is recorded. If only the tracker changed since the last import, show the old and new values for review. If Neon was edited independently, preserve it and flag any divergence. A first-run nonblank disagreement requires resolution. A blank or vanished tracker row never clears data.
- Leave `EBS_ROSTER_MODE` unchanged. While Clerk decides access, a Neon-only update will not change the current Account page. Flag missing or divergent live Account links for the existing Team bulk assignment workflow. If the broader roster is already authoritative, disable Clerk status imports. No student data in public assets, analytics, routine logs or source control.

## Acceptance criteria

1. A preview accounts for every selected source row and produces zero external changes. A protected report shows proposed field changes, evidence, conflicts and skipped reasons. Only aggregate counts appear in ordinary output.
2. Applying the reviewed batch changes only approved fields for the specified users and instance. A stale source, wrong environment, changed status, conflicting edit or unverified identity blocks the affected write. Each committed change has an append-only event. Repeating the same run makes zero new writes or events.
3. Both historical and new onboarding reuse verified resources. A verified welcome survives interruption between Gmail and Neon. A recovery run records missing evidence without sending again.
4. A different workbook, renamed tab, derived profile or non-target account produces zero writes. Existing access and bulk document assignment remain unchanged. Research work, document contents, folders and correspondence stay outside the roster.
5. A missing roster schema produces a source-only report. The importer never runs migrations. Once the schema exists, its seed operation only inserts absent rows. Its enrichment operation can change only the mentor pair, verified document URL and once-only welcome pair. Unknown modes, missing evidence for eligibility or incomplete account lookups block writes.
6. The reviewed batch and an independently refreshed source must agree. A second read of the same saved file is insufficient. Edits to progress, notes, check dates or ordering alone do not change the selected identities or approved patch. A new duplicate elsewhere on the tab blocks the affected identity.
