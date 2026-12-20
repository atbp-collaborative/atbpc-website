# Admin calendar schedule implementation plan

## Goal

Make `/admin/calendar` a session-management view: Schedule is the first and default tab, selecting a day shows its sessions, and admins inspect sessions through a details modal. Creation lives at `/admin/calendar/create`, with the public discovery form layout and an admin-specific calendar. Remove the Settings tab. Admin-created sessions must reserve availability in the public discovery scheduler.

## Current implementation

- `AdminCalendarClient.tsx` defaults to Requests and renders Requests, Schedule, and Settings tabs.
- Schedule reuses the public `DemoScheduler` with fixed-slot blocking controls.
- Both views read `scheduler_requests` and `scheduler_blocks` through separate admin/public APIs. The public API exposes scheduling fields only.
- The database restricts timed requests to 10:00, 14:00, and 19:00. Its conflict policy also reserves neighboring fixed slots, includes overnight effects, and reserves three following working days for multi-day sessions.
- Public bookings, admin decisions, and block changes use a shared database transaction lock to prevent concurrent conflicts.
- Development Gate Pass uses isolated preview data. It must remain isolated from live APIs.

## Proposed behavior and assumptions

- Keep Requests as the second tab and retain its review workflow.
- Use an admin-specific month calendar with session counts/status markers, month navigation, and a Today control. Permit inspecting every calendar day, including historical dates.
- Show a chronological session list next to the selected date on desktop and below it on mobile. Include sessions spanning that date and display clear pending/approved/rejected/cancelled statuses. Provide an empty state when no sessions exist.
- Clicking a session opens its details modal, including contact/project/intake information, schedule, status, and existing decision actions.
- Place a Create a session button in Schedule. Prefill the selected date; allow any future date and custom start/end times in Asia/Manila, independent of public weekdays, fixed starts, lead time, and booking horizon.
- Admin-created sessions are approved immediately. Reuse the public discovery form's client details, client address, project classification and site address, and conditional meet-up venue/location fields. Support custom timed sessions, all-day meet-ups, and multi-day meet-ups, with optional notes.
- Creation uses a month calendar with reserved-date markers, an existing-session list, and available/reserved time choices alongside custom time inputs. Both public and admin flows use shared intake field components and intake validation.
- “Translate in the public page” means the session makes affected public slots unavailable. Private session/client details remain visible only to authorized admins.
- Preserve existing public booking and buffer rules. Extend conflict calculations to custom intervals without silently changing those rules. For custom intervals, reserve each public slot whose session interval overlaps the custom interval; apply the existing neighboring-slot policy to those occupied fixed starts. Direct custom-to-custom overlaps are also conflicts.
- The day list replaces slot-click block toggling in Schedule. Existing saved blocks continue to reserve time and are included in creation conflict checks.

## Implementation sequence

### 1. Extend session persistence and conflict validation

- Add an additive Supabase migration for explicit timed-session duration and creation source/creator metadata. Backfill existing timed sessions using the current type durations; relax the fixed-start constraint for admin-created sessions while retaining public input restrictions.
- Update SQL availability helpers to understand custom start/end intervals, existing blocks, active pending/approved requests, all-day spans, and multi-day trailing holds. Reuse these helpers for public booking creation, admin creation, block creation, and reapproval of inactive sessions.
- Add an authenticated admin creation RPC with the existing role/MFA checks and shared advisory transaction lock. Check conflicts and insert the approved session plus audit entry in the same transaction.
- Return a conflict response when another booking wins a concurrent race. Keep rejected/cancelled sessions from reserving availability.

### 2. Add the admin creation API and shared mappings

- Add `POST /api/admin/calendar/sessions` using `getSchedulerAdmin`, strict request validation, and the new RPC. Return validation errors and HTTP 409 for scheduling conflicts.
- Extend `SchedulerRequestRow`, `DemoRequest`, and `toCalendarState` with duration and source metadata as needed.
- Extend the public availability projection with the nonprivate fields required to calculate custom session occupancy. Keep names, emails, intake details, notes, and creator identifiers out of public responses.
- Align TypeScript availability checks with SQL so the public UI and server enforce the same rules.

### 3. Build the admin Schedule view

- Introduce a dedicated admin calendar component instead of rendering `DemoScheduler` in admin mode.
- Render Schedule first, initialize it as the default tab, and remove Settings state, tab controls, and panels.
- Implement month/day selection, session markers/counts, a selected-day chronological list, status labels, and loading/error/empty states.
- Keep selected date separate from the session selected for the details modal. Show multi-day sessions on every date they span.

### 4. Add details and creation modals

- Extract reusable session details from the existing Requests panel for the Schedule details modal. Preserve version-aware decision handling and refresh data after mutations.
- Implement the creation form with date/time inputs, end-after-start validation, a same-day existing-session summary, and an inline conflict message.
- Use client-side conflict checks for immediate feedback and database validation as the final authority. Disable duplicate submission; keep entered values after errors; refresh and select the created session after success.
- Provide accessible dialog labels, keyboard operation, Escape/close behavior, focus containment/restoration, background scroll handling, and responsive layouts.

### 5. Synchronize public availability and development preview

- Save real admin-created sessions in the shared scheduler tables so the public availability API includes them automatically.
- Use the existing refresh-on-focus and 30-second polling behavior for open public pages. Public booking submission must reject stale conflicting selections immediately at the database level.
- Extend isolated preview state to demonstrate admin creation and conflicts without calling privileged live APIs. Keep preview sessions separate from real public availability.

### 6. Verify the complete workflow

- Add focused unit/API tests for custom intervals, boundary times, pending/approved conflicts, rejected/cancelled exclusions, existing blocks, all-day/multi-day holds, and public/SQL rule parity.
- Verify the migration/RPC against a disposable database, including concurrent admin/public creation: exactly one conflicting reservation succeeds, and failures leave no partial session/audit records.
- Add browser coverage for tab ordering/default, Settings removal, date selection, multi-day listing, details modal, successful creation, conflict errors, and preview isolation.
- Verify admin creation reduces public availability without exposing private data; test stale public submissions and unauthorized admin creation.
- Check desktop/mobile layouts and keyboard modal behavior. Run TypeScript checking, relevant Vitest/Playwright suites, and a production build.

## Completion criteria

- Schedule opens by default and precedes Requests; Settings is absent.
- The admin calendar has its own layout and day selection displays session entries rather than time-slot buttons.
- Session entries open a details modal with working review actions.
- Admins can create an approved session at a custom date/time, with clear conflict feedback and race-safe persistence.
- Saved admin sessions affect public availability while client details remain private.
- Existing booking rules and saved data remain compatible; the migration must be applied before releasing the updated application.

## Implementation status

Implemented the separate admin calendar, Schedule-first tabs, daily session lists, session details modal, authenticated creation API, shared custom-time conflict rules, and isolated development preview. The Requests tab remains dedicated to public submissions. Existing saved blocks still reserve availability.

The Create a session action now links to `/admin/calendar/create`, carrying the selected date. This page shares `DiscoveryIntakePanel` and the client/project/venue modals with the public discovery page. It uses the same left-form/right-calendar layout, with `AdminSessionPicker` on the right. Saving uses the existing complete-intake API and returns to the saved date and session details. The former creation wizard modal was removed. Both the new route and its client enforce admin access.

The creation page fills the available admin content width. Its Create session action sits in `AdminHeader`; the repeated page title/subtitle, preview notice, and back link are removed. A single main content region scrolls both columns and the complete time list. Dates and multi-day ranges are selected directly in the calendar; the date inputs below it are removed. The Calendar breadcrumb retains navigation back to the selected date.

Validation completed:

- TypeScript checking and all 81 unit/API tests passed.
- The production build passed with the shared intake fields and calendar picker. The authenticated calendar route remains dynamic.
- Desktop/mobile creation-page navigation, shared detail-modal buttons, conflict feedback, cancellation, details-dialog focus restoration, and responsive layout checks passed.
- Desktop/mobile route authorization, all-day/multi-day creation, public submission regressions, and custom session availability checks passed. The final targeted run also verified the page header and create action remain visible on desktop.
- Public discovery regressions and custom admin-session availability checks passed. One mobile intake-modal test timed out on the first run and passed on rerun.
- The original and new SQL migrations ran successfully in a disposable PostgreSQL engine, including rerunning the new migration, role/MFA checks, atomic failure/audit checks, reapproval conflicts, and 528 SQL/TypeScript conflict comparisons.
- The disposable engine serializes statements; its queued-contender test does not replace a multi-connection PostgreSQL race test. All scheduler mutation functions use the same existing advisory transaction lock.

The creation flow now saves the entire public-shaped intake JSON through `scheduler_admin_create_intake`, including both addresses and venue details. The former minimal-creation RPC is internal only. Tests cover full intake persistence for all booking modes and conflict-safe reapproval of multi-day sessions.

Before deployment, apply `supabase/migrations/20261219_admin_calendar_sessions.sql`, followed by `supabase/migrations/20261220_admin_session_intake.sql`, to the target Supabase database. No live database changes or deployment have been performed. Gate Pass remains an isolated local preview; authenticated admin sessions use Supabase. Unrelated workspace changes were preserved.
