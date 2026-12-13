# Non-Exeter roster planning post-mortem

December 13, 2026 · [Revised specification](../../.planning/specs/researcher-tracker-roster.md) · [Revised runbook](../../.planning/plans/researcher-tracker-roster.md)

## What happened

The first plan grouped 96 tracker rows by the visible form of their document link. Its summary suggested that only the 24 exceptions needed review. All 96 still need identity and admission checks. The plan had also combined steps from two different Git revisions and described the import as though the necessary database and Google integration were available together.

This was a planning error. No import ran. A read-only check of the connected Neon main branch found the old folder table and no participant, event or migration history tables. There was no database or communications incident to reverse.

## What the follow-up found

| Finding | How it could fail | Correction |
| --- | --- | --- |
| 72 direct document targets, two folders and a redirect | Treating a non-direct link as missing could duplicate work. | Resolve folder contents and validate the destination of a known Google wrapper. One folder contained a matching Doc and one exposed a research-plan PDF. The wrapper led to another Doc with no Contact tab. Keep all three as distinct review cases. |
| Six rows with onboarding dates lacked direct Doc links. Five direct links lacked onboarding dates. | A date or last-email entry could be mistaken for a completed welcome. A blank date could cause a second send. | Require event-specific Sent evidence. Keep legacy sends with unknown individual attribution on a permanent send hold pending resolution. |
| The research registration update and the mentor welcome use different subjects. | A single timestamp could suppress the wrong email. A unique record written after sending cannot prevent concurrent sends. | Reserve the roster field for the mentor welcome. Check both histories separately. Require one authorized sender and a durable pre-send claim for any future automated sending. |
| The existing registration instructions add the tracker row after sending. | A tracker-first import could omit new students or wait for a send that depends on onboarding. | Place a separately authorized tracker intake step after application review and before document work. Report missing rows without silently appending them. |
| The plan allowed a status upgrade while describing the importer as enrichment only. | A spreadsheet operation could change future access or revive a stale decision. | Separate creation of a missing, already Accepted record from enrichment. Never update an existing status. Leave disputed or Pending records to Team administration. |
| A local file was expected to prove that Google data was current. | Rerunning the same file could approve a stale student, mentor or document. | Require a second independent connector read and tie the reviewed changes to the selected identities, target, evidence and expected roster state. Reject changed inputs. |
| Local main at `3ccd9f6` lacks the database helper and aggregate test script present in `origin/main` at `95a09d8`. | A builder could start from the wrong revision or apply a partial migration. | Check the selected base, schema and tests before building. Keep preview useful before migration. |

## Evidence and limits

The repeat read of the Non-Exeter tab matched the first snapshot for all 96 rows across name, email, mentor, link and presence of the two history fields. The two additional Doc IDs were distinct from each other and the original 72. The folder and redirect checks examined metadata, access and available Contact evidence. These checks do not establish that the 74 Doc targets are all appropriate assignments.

The private review list contains the row references. No student data belongs in this review. Account matching, application evidence, complete permission checks, Sent reconciliation, database concurrency and recovery still require verification before live use. No site-wide switch or changes to the separate mentor-monitoring workflow are part of this work.
