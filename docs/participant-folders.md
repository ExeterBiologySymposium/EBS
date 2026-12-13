# Participant research documents

## Bulk assignment

Open [EBS Admin](https://www.exeterbiosymposium.page/admin.html) → **Participants → Accepted → Bulk assign research documents**. Paste a two-column Markdown table or copy two spreadsheet columns, with the participant's name or EBS account email in the first column and the full document URL in the second. Select **Preview matches**, review the listed accounts, then select **Save matched links**.

Rows marked `n/a` or missing a URL are skipped. Correct a name that appears ambiguous or unmatched by using the participant's EBS account email. Saving replaces existing assignments for matched rows. The import reports failed saves and lets you retry those separately.

## Individual assignment

1. In [EBS Admin](https://www.exeterbiosymposium.page/admin.html), open **Participants → Accepted** and find the participant's account.
2. Open **Research document link** on their row. Paste the full document URL, including any selected tab or heading, and choose **Save document link**.
3. Grant the participant access in Google Docs. In their EBS Account, the participant can use **Open research document** once the link has been saved.
4. To remove the link from Account, clear the field and save. To revoke access to the document itself, update its Google Docs sharing permissions.

Links are stored in private Clerk metadata. Accepted members see only their own assigned link. Approving an account grants access to member resources. Assign the document separately.

The existing endpoints remain **GET /api/participant-folder** for a participant's assignment and **GET/POST /api/team-admin** with `action=folder-link` for Team assignment. The participant endpoint is read-only. Both endpoints check current access and send private, no-store responses.

## Retired Google Drive provisioning

Earlier versions of the site created a Google Drive folder and a copy of a template document for each participant automatically. That system has been removed. The website no longer creates, shares, or reads Drive files; Account shows only the document link a Team member saves above (stored in the participant's private Clerk metadata under `ebsResearchFolderUrl`).

What is left over, and what to do with it:

- **Existing Drive folders and documents** created by the old system stay in the EBS owner's Drive and keep their Google sharing permissions. To give a participant one of them, paste its link as described above. To revoke access, change the sharing in Google Drive.
- **The `ebs_participant_folders` table** (created by [scripts/sql/participant-folders.sql](../scripts/sql/participant-folders.sql)) is unused legacy. No code reads or writes it. Keep it, or drop it once nobody needs the old folder mappings.
- **Environment variables** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `GOOGLE_DRIVE_OWNER_EMAIL`, `EBS_DRIVE_ENABLED`, `EBS_DRIVE_STAFF_EMAILS`, `EBS_DRIVE_PARENT_ID` and `EBS_DRIVE_TEMPLATE_ID` are no longer read and can be removed from Vercel. The retired service-account variables (`GOOGLE_SERVICE_ACCOUNT_*`) are not read either.
- **`EBS_DRIVE_DATABASE_URL` is still read**: organization administration and website content use it as a fallback when `EBS_ORG_DATABASE_URL` is not set. Do not remove it unless `EBS_ORG_DATABASE_URL` is configured.
- **The owner OAuth client** in Google Cloud is no longer used by the website. Revoking it, or the owner's grant in [Google Account connections](https://myaccount.google.com/connections), does not affect the site.
