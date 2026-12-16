# Non-Exeter roster operations

This operator tool reconciles the **Non-Exeter** tab with the private participant table. It cannot write to Google or Clerk, send mail, change existing approvals or enable roster access on the site. The current Account link remains in Clerk. Resolve discrepancies separately using the Team bulk assignment tool.

## Capture the source

Use the EBS onboarding workflow in Codex. Read current metadata, verify workbook and numeric tab ID against the operator configuration, then read the entire A:E range through the last grid row including header. Use native cells with formattedValue, userEnteredValue, chipRuns, hyperlink and textFormatRuns. Keep only these fields. For people, verify actual email addresses. For links, extract native targets and retain tabs and fragments. Never follow arbitrary links. Resolve known Google wrappers by inspecting the destination and verifying the ID in Drive. Inspect folder contents before choosing any document. Keep PDFs, ambiguous resources and incomplete identity evidence on hold.

In a private directory outside the checkout (mode 0700), create a mode 0600 JSON manifest. Never paste student data into a command line, logs, repository or public artifact. The capture is a trusted operator handoff. The CLI checks structure and matching targets. It cannot prove that an operator independently reread Google, checked permissions or verified Sent. Do those checks in the same supervised session before apply.

Example with fictional values, abbreviated to one row. Use actual distinct connector capture references and current ISO timestamps with timezone.

```json
{
  "workbook":"example", "sheet":10, "title":"Non-Exeter",
  "capture":"example-first-read", "at":"2026-12-13T14:00:00Z",
  "cells":[
    [{"formattedValue":"Location"},{"formattedValue":"Reseacher"},{"formattedValue":"Email"},{"formattedValue":"Mentor"},{"formattedValue":"Document Link"}],
    [{"formattedValue":"International"},{"formattedValue":"Ada Sample"},{"formattedValue":"ada@example.test"},{"formattedValue":"mentor@example.test"},{"hyperlink":"https://docs.google.com/document/d/exampleDocId/edit"}]
  ],
  "rows":[{
    "name":"Ada Sample", "email":"ada@example.test", "selected":true, "affiliation":"external",
    "application":"ada@example.test", "submitted":"2026-12-10T21:00:00Z", "route":"individual",
    "mentor":{"email":"mentor@example.test","name":"Example Mentor","verified":true},
    "document":{"url":"https://docs.google.com/document/d/exampleDocId/edit","contact":"ada@example.test","parentVerified":true,"folderEditor":true,"fileEditor":true},
    "welcome":{"event":"mentor-welcome","recipient":"ada@example.test","sent":"2026-12-11T19:00:00Z","sender":"user_example","verified":true}
  }]
}
```

- Supply the cell arrays from the connector's rowData values. Provide one evidence object per nonempty B:E row in the same order. Include unselected rows with selected false for duplicate checks. Keep name, email, mentor email and link aligned even for incomplete rows. Use empty strings for absent identities. Omit missing evidence groups. Only use external for confirmed non-Academy students. Geography alone cannot decide enrollment.
- Use the reviewed Researcher Email, actual timestamp and individual or school route. Set schoolConfirmed true only after school confirmation, required for school routes and all late submissions. Review missing tracker entries before provisioning. A tracker entry never approves a student.
- Set mentor verified only after checking the directory and resolving any Contact discrepancy. For document evidence use the exact Contact email, verified hierarchy and effective editor access on both folder and file. For unresolved links use the source URL without verification flags. For a reviewed indirect target include indirect true, source with the exact tracker URL, resolved true and the verified native Doc URL. Never overwrite an original student file.
- Use welcome only for the actual mentor welcome. Check the EBS Sent message, sender, recipient, event, mentor CC and document. Supply the verified individual Team user ID and original timestamp. Keep the Sent ID in the private onboarding history. Hold unknown attribution, check drafts and Sent before any retry, and never infer a send from onboarding dates or registration updates. After an interruption, reconcile the original message before continuing. No send is authorized by an import.

## Preview and apply

Use project dependencies and a current Node runtime. Set EBS_TRACKER_WORKBOOK and EBS_TRACKER_SHEET independently from the verified configuration. Every report must be a new path in the private directory. Source-only checks cell identity and duplicate addresses without calling Clerk or Neon.

```sh
npm run roster:tracker -- --source-only --manifest "$INPUT" --report "$SOURCE_REPORT"
```

For connected operations load the existing production Clerk, Team, pool and database settings privately, including EBS_ORG_INSTANCE_ID. Set EBS_TRACKER_DATABASE to the approved Neon endpoint host plus slash and database name (no credentials), after checking its project and branch. Use a current authenticated Team session token in EBS_TEAM_SESSION via the protected environment. Never commit tokens. Renew expired sessions and re-preview any unfinished subset. Keep EBS_ROSTER_MODE unchanged.

Run the migration preview first. It checks the recorded migration history. Rehearse on an isolated database before any approved production migration. The first two migrations reuse the organization and content SQL. The third adds roster, invitations, version guards and append-only events. A pre-existing unversioned roster needs separate review. The importer never runs DDL.

```sh
npm run db:migrate
npm run db:migrate -- --apply --confirm-instance="$EBS_ORG_INSTANCE_ID" --confirm-database="$EBS_TRACKER_DATABASE"
```

Start with a single approved student. Set PHASE to seed for missing records already Accepted in Clerk. After readback, create a new preview with PHASE set to enrich. Review each proposed field and hold. A report marked sourceOnly cannot authorize writes. Store the reviewed digest privately. Collect a fresh capture with an independent reference immediately before apply. Use small batches that fit the session lifetime and five-minute refresh window.

```sh
npm run roster:tracker -- --phase "$PHASE" --manifest "$INPUT" --report "$PREVIEW_REPORT"
npm run roster:tracker -- --phase "$PHASE" --manifest "$INPUT" --refresh "$REFRESH" --report "$APPLY_REPORT" --apply --confirm-instance="$EBS_ORG_INSTANCE_ID" --confirm-database="$EBS_TRACKER_DATABASE" --confirm-plan="$DIGEST"
```

Apply requires an interactive terminal. The input and refresh must resolve to the same reviewed changes. Each participant commits independently with an event and readback. Stop on a stale guard, failed verification or timeout. Inspect the private events by run reference (digest) and compare the affected row to the private report before a fresh preview. Never assume earlier commits rolled back. Check the source again for concurrent Google edits. Expect zero outstanding changes for the reviewed batch. Resolve held fields separately. Never clear an audit event or reverse an admission automatically.

## Hosted Team session

When the production credentials are available only on the server, the Team-only import action uses the existing Clerk session. No session token or Clerk secret goes in an uploaded file. The production deployment must have EBS_TRACKER_WORKBOOK, EBS_TRACKER_SHEET and EBS_TRACKER_DATABASE pinned independently, and the migrated schema must already exist. The action fails closed without EBS_TRACKER_BATCH_HASH. Set that deployment-scoped value only for an independently reviewed capture. Compute it from the exact parsed input object, removing only the top-level capture reference and time.

```sh
node --input-type=module -e 'import {readFileSync} from "node:fs"; import {createHash} from "node:crypto"; const {at,capture,...batch}=JSON.parse(readFileSync(process.argv[1],"utf8")); console.log(createHash("sha256").update(JSON.stringify(batch)).digest("hex"))' "$INPUT"
```

On the deployed site, open the Accepted view at `/admin.html?roster=1`. Choose the reviewed file and preview the proposed changes. Independently refresh Google evidence and upload the fresh file for apply. The content, field order and selection must stay identical for this batch. Changed inputs require a new review and pin. A fresh timestamp alone cannot demonstrate a Google read. The server checks Team membership per request, reevaluates each account and reads back the event and participant. Preview again after any interruption. Remove the deployment pin when the batch is complete.
