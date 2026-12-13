# Design audit results

The shared EBS identity works across page types. The main usability gaps occur when an existing participant arrives at registration and when a mobile visitor looks for the next action.

## Phase 1 — Critical

- **Register** currently offers the student selector to every visitor. Give existing members a visible sign-in action beside the approval-status prompt. Use distinct student, school and judge routes with short descriptions. Keep the school application for students separate from the educator form.
- **Member links** currently send visitors to a screen that only explains registration. For a valid member destination, lead with the resource name, Accepted access requirement and Sign in. Return accepted users to the resource and show pending users their approval status. Keep the student eligibility flow as its own destination.
- **Student research** currently hides the most relevant link far down the page. Add a compact jump to the timeline and eligibility near the introduction. Keep the complete timeline and support sections.

These changes let each audience reach the action the referring link promised.

## Phase 2 — Refinement

- **Home** at 375 × 812 has a 257-pixel squaremark starting at y=693. Check eligibility starts at y=971. Group the student and school actions with the introduction and reduce the secondary mark at narrow widths. Keep the full-bleed photo, white overlay navigation, controls and reduced-motion behavior.
- **Interior layouts** reserve 64–74 pixels for a fixed header in addition to the space occupied by the sticky header. Remove that extra offset in the shared shell. Keep the existing heading rhythm, anchor clearance, member back links and editor preview spacing.
- **Schedule** uses a 620-pixel table on phones. Let text wrap and stack time, event and location where needed, preserving table semantics, chronological order and desktop alignment. Present the closed deadline in past tense and emphasize the upcoming checkpoint.

The hierarchy and spacing changes follow the routing fixes so the right action receives visual priority.

## Phase 3 — Polish

- **Eligibility and help** currently place a generic select label immediately after body text. Use an explicit, spaced label for each audience, visible focus and an announced result. Changing route clears prior presenter confirmation.
- **Loading and empty states** should explain the next step for unavailable sign-in, no document assignment and no search results. Keep working retry actions and accessible status text. Distinguish an unassigned document from a failed request.

These states need the same visual hierarchy as successful actions.

## Design system updates required

Reuse the existing light theme, type scale, crimson and Harkness colors, surface, line and gutter variables, buttons, shells and disclosures. No new palette or component library is required.

## Implementation notes

- In `src/site.tsx` and `src/styles.css`, group hero actions before the squaremark on phones. Scope spacing changes to the sticky header's main content and preserve the home overlay.
- In `src/pages/register.tsx` reuse existing role text and links. Keep the form selector in `src/registration-eligibility.tsx`. In `src/auth.tsx` keep protected destinations behind the existing server check.
- In `src/pages/schedule.tsx` and `src/styles.css` preserve column headers and apply phone layout only to the symposium agenda. In `src/content/view.tsx` use existing timeline and eligibility destinations.
- Check the header, open menu, search dialog, return focus, long labels and anchor position at 320, 375, 768 and 1280 pixels.
