# Replace participant folder creation with assigned document links

Approved and implemented locally. See the [specification](../specs/participant-research-documents.md) and [screen changes](../design/screens/participant-research-documents.md).

1. Add regression assertions to the existing API and rendered Account tests. Cover an Accepted user with an assignment, an unassigned user with legacy folder data, rejection of the old provisioning request, account isolation, admin-only writes, clearing an assignment, and approval without a Drive side effect. Confirm the affected assertions fail before changing application code.
2. Reuse the current Clerk metadata key and Team authorization checks. Make the participant route read-only and remove provisioning from the participant and admin entry points, including approval and bulk creation. Keep existing Google files and Neon mappings out of the change.
3. Update the Account and Admin controls and the related help and policy copy. Use existing styles and components and update generated copy or search data where required by repository checks.
4. Run the organization API and UI suite, typecheck, production build, relevant help and SEO checks, and diff validation. Use the fake-provider browser fixture to verify Account and Admin at desktop and mobile widths. Review the diff for cross-account visibility and stale callers.
5. Add a paste-and-preview bulk importer to the Accepted view using the existing paginated roster and Team-authorized assignment request. Test matching and exclusions first, then verify the paste-to-save flow and recoverable failures in the browser fixture. Process supplied links in authenticated production only when available. Deployment is a separate authorization.

## Verification

- The provisioning, Account display, and saved-copy regression tests failed before the application changes and passed afterward. The organization and website-content suites, FAQ and SEO checks, and production build passed.
- The local browser fixture verified desktop keyboard assignment, mobile display, retention of the saved link after a failed clear, and disappearance of the link after a successful clear.
- The bulk import regression tests cover Markdown and spreadsheet rows, full URLs, duplicate targets, ambiguity, and skipped rows. Browser verification confirmed that preview performs no writes, later roster pages are included, blank links preserve existing assignments, and retry submits only failed rows. The production build and all 38 organization tests passed.
- The live admin page requires an authenticated EBS Team session. No roster assignments or deployment were made.
