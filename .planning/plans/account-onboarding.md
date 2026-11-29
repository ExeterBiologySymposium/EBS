# Implement Account onboarding

1. Extend the existing Account render and content tests. Confirm Pending currently fails the embed and action checks and Accepted fails the email and Discord placement checks. Cover unavailable and signed-out isolation, prefill, editor preview, and defaulting of new fields in saved Account copy.
2. Extract the existing signed-in Google Form component for use by both Student registration and Account. Preserve the approved Google Forms URL checks, prefill, and fallback behavior. Reuse the existing submission checkbox and its per-user storage on Pending Account.
3. Update the Pending and Accepted Account markup and scoped CSS to match the design. Preserve approval refresh, Team tools, participant help, research document access, and member destinations.
4. Add the new Account copy to the existing editor fields. Default missing fields when reading stored drafts, publications, and history through the existing Account compatibility hook. Keep stored custom text and invite destinations.
5. Run the Account regressions, `npm run test:org-admin`, `npm run test:content`, and `npm run build`. Check desktop and narrow mobile layouts with local test accounts or fixtures. When Google Forms is reachable, check the visible form and submit control without sending a response. Confirm the existing invite destination and new-tab behavior.
