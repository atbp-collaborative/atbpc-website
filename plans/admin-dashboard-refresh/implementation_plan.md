# Admin dashboard, sidebar, and calendar implementation plan

Status: implemented. Verification results are recorded below.

## Findings

- `AdminSidebar.tsx` defines three accordion groups and label subtitles. Its navigation already scrolls independently of the profile, but the Dashboard link is currently inside that scrolling area.
- `AdminDashboardClient.tsx` contains the Microsoft test link, public preview, and existing metrics. People already show Published/Drafts; roles show track counts and projects show Built/Ongoing.
- `/admin/calendar` calls `getSchedulerAdmin()` and redirects every 403 to Dashboard. The guard requires a real Supabase user, an admin/superadmin profile, and AAL2. Gate Pass creates only a simulated browser session. Middleware can send an unauthenticated calendar visitor to Login and then Gate Pass can send them back to Dashboard.
- Scheduler APIs use the same guard. Scheduler database policies and mutation functions also require AAL2, so changing the page redirect alone cannot fix access to data.
- Calendar records are shared Supabase data. Proposal, application, and partnership lists currently read browser-local records through `src/lib/admin/intake-local.ts`; their summaries must use that same source and disclose “This browser only.”
- Microsoft integration includes `/admin/microsoft`, `/api/microsoft/start`, `/api/microsoft/callback`, and `src/lib/microsoft/*`, plus configuration and placeholder UI/copy.
- The working tree contains existing changes. Preserve these and keep implementation edits scoped to this task.

## 1. Remove Microsoft 365 integration and update Gate Pass chip

- Change the current role text in the Gate Pass pill to white.
- Remove the dashboard Microsoft 365 test button.
- Remove the Microsoft test page, OAuth start/callback routes, and their dedicated helpers. Remove the integration configuration block from `.env.example` and update active documentation that instructs users to configure it.
- Remove the calendar's disconnected badge and invitation integration placeholders.
- Remove OneDrive placeholder actions and sync copy from intake views, including their unused imports. Correct the career email's claim that submissions are automatically appended to Excel.
- Replace scheduler/public discovery copy that promises Microsoft Teams integration with accurate online-session wording. Keep unrelated Microsoft Forms functionality outside the Microsoft 365 integration removal.
- Search remaining active code for dangling imports, routes, configuration references, and Microsoft integration claims. Historical planning documents may remain as history.

## 2. Restructure the sidebar

Final order:

1. Dashboard — pinned beneath the brand/header.
2. Calendar.
3. Content Management accordion:
   - Manage People.
   - Manage Roles.
   - Manage Projects.
   - Manage Content.
   - Manage General Info.
4. Proposal Requests — top-level entry.
5. Applications — top-level entry.
6. Partner Applications — top-level entry.
7. Super Admin Panel — superadmin only.
8. User/role avatar area — pinned at the bottom.

- Remove the Info Management and Requests Management accordion definitions.
- Remove all navigation entry subtitles and the subtitle rendering markup.
- Expanded sub-items have no vertical connector lines or left borders.
- Keep active-route highlighting, automatic expansion for active content routes, mobile drawer closing, and existing role visibility rules.
- Place Dashboard outside the scroll container. Give only the middle navigation `min-h-0`, flexible height, and vertical overflow. Keep the brand, Dashboard, and profile sections non-shrinking.
- Apply the same structure to desktop and mobile, using viewport-constrained height so browser chrome and short screens do not hide the profile.

## 3. Correct calendar access before using its dashboard summary

- Reproduce navigation and direct URL access in Gate Pass and real-session modes; distinguish missing session, missing/incomplete MFA, denied role, and data-loading failures.
- For live access, preserve the existing admin/superadmin and AAL2 requirements in the page, API handlers, and database. Route missing-session/MFA cases into the existing login/2FA flow with `/admin/calendar` as the return destination; ensure login honors that return destination.
- Show an explicit access-denied state for editors and an actionable error/retry state for loading failures instead of silently returning to Dashboard.
- In non-production Gate Pass mode, allow a clearly identified calendar preview with isolated in-memory fixture/empty data and local preview interactions. Use this preview source for its dashboard summary too. Simulated editor roles remain denied. Do not use a simulated browser role to authorize live scheduler reads or writes.
- Keep the preview branch restricted to `NODE_ENV !== 'production'` plus the existing Gate Pass flag. Live scheduler APIs continue requiring real authentication.
- Ensure the client does not fetch privileged scheduler data before role/auth initialization is complete.

## 4. Refresh dashboard metrics and summaries

- Make Team Members, Studio Roles, and Projects footers display only Published and Drafts, with their counts. Use each entity's existing `isDraft` state; role visibility is a separate field and must not be treated as draft status.
- Remove Built/Ongoing and role-track footer metrics and their unused calculations/imports.
- Add two responsive summary cards between the primary metrics and recent-projects section:
  - **Calendar:** pending request count and next approved upcoming session date/time, plus a Calendar link. Use Asia/Manila explicitly. Show “No upcoming sessions” when empty; show “All day” or a date range for untimed/multiple-day sessions. Exclude rejected/cancelled requests and past sessions from the next-session selection. Pending count means requests currently marked pending.
  - **Requests:** separate Proposal Requests, Applications, and Partner Applications counts with links to their lists. Count existing records rather than inventing a pending status, since intake records have no workflow status. Label these counts as browser-local and update on `storage` and `intake-records-changed` events.
- Limit the new operational cards to admin/superadmin roles, matching the destination pages. Initialize data loading only after the role is known.
- Render loading, empty, and unavailable states distinctly; failed calendar loading must not appear as zero pending requests.
- Remove the Public Preview card, retain System Status and recent projects, and update `AdminDashboardSkeleton.tsx` to match the new layout.
- Remove unused general-info loading from the dashboard if it remains unused after these changes.

## 5. Verification

- Run `npm run typecheck` and the existing form/calendar tests. Run a production build to catch removed-route/import problems.
- Add focused regression tests for next-session selection (timezone, past/rejected/cancelled sessions, all-day/range sessions, no approved sessions) and calendar auth outcomes (unauthenticated, MFA pending, admin, superadmin, editor, local Gate Pass preview, production Gate Pass).
- Verify calendar APIs still reject unauthorized callers and preview actions never reach live scheduler mutation endpoints.
- Check desktop, short-height desktop, and mobile drawer behavior: expanding Content Management creates a scrollbar when needed while Dashboard and the profile remain visible.
- Check light/dark themes, white role text, top-level request links, removal of subtitles/accordions/Microsoft UI, card footer counts, summary links, and loading/empty/error states.
- Verify a local intake create/delete updates summary counts and the corresponding list consistently.

## Delivery order

1. Remove integration code/copy and update the chip.
2. Restructure the sidebar.
3. Fix calendar navigation/auth handling and local preview behavior.
4. Add dashboard summaries and footer changes; update skeletons.
5. Run focused checks and report results and any environment-dependent verification limits.

## Verification results

- `npm run typecheck`: passed after regenerating route types for the removed Microsoft routes.
- `npm run test:forms`: all 70 tests passed, including calendar summary, authorization, preview isolation, and login destination regressions.
- Three browser regression tests passed in installed Edge against the local development server: short-screen sidebar pinning and border-free sub-items; browser-local request count updates and theme switching; calendar route/preview blocking/API isolation; mobile drawer pinning and editor denial.
- Browser screenshot reviewed at `test-results/admin-dashboard-desktop.png`.
- Browser checks required running Edge and the local server outside the filesystem sandbox because sandboxed Edge exited during launch.
- Live admin/2FA interaction and production RLS were not exercised against a real authenticated account; authorization outcomes were checked with mocked sessions and an unauthenticated API request returned 401.
- `npm run build`: passed. Supabase DNS lookups were unavailable in the sandbox during prerendering; the existing empty/fallback handling allowed the build to complete. No live-data verification is implied by this build.
