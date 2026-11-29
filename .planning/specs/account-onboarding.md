# Pending and Accepted Account views

Both views are signed-in states of `account.html`. Pending participants should be able to apply from Account. Accepted participants should see their email and Discord onboarding as soon as they open Account.

## Acceptance criteria

- Pending leads with **Submit your student application** and explains that submitting the individual Google Form is the next step toward acceptance. It asks students to use their EBS account email and explains that the EBS team reviews applications before approving accounts.
- Pending embeds the supplied Google Form and offers a visible **Open application in a new tab** link. The embed reuses the existing verified email and full name prefill when available. The iframe adapts to the site's available width and accommodates the longer mobile layout. Students who already applied are told to wait for review and can check their approval status. The existing self-reported submission check continues to work.
- Accepted leads with **Check your acceptance email**, names `exeterbiosymposium@gmail.com`, and suggests checking spam. **Join the EBS Discord** uses the Account view's existing configured invite. Assigned research documents, participant help, active member destinations, and account settings remain accessible.
- The form appears only in the signed-in Pending Account view and stays inert in editor previews. Accepted guidance and Discord stay in the Accepted view. Signed-out, loading, and unavailable states retain their existing access behavior.
- Existing Account publications, drafts, and archived versions still load. Existing editorial values, including the configured Discord invite, carry forward.
