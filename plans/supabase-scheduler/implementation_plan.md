# Supabase-backed discovery scheduler — implementation plan

## Goal and scope

Replace the discovery scheduler's browser `localStorage` state with shared, persistent data in Supabase Postgres. The `/admin/calendar` scheduler is available to **superadmin and admin** accounts; editors and unauthenticated users cannot read requests or change the schedule. The public discovery form remains available to visitors and can submit a request, but it cannot read visitor details or administer bookings.

“Supabase storage” here means **Postgres tables in the Supabase project**. Booking requests, availability rules, blocks, and audit records are structured relational data. Supabase Storage buckets are for files and are not needed for this migration.

This phase makes website booking requests real and persistent. Microsoft 365 free/busy, Teams invitations, and Outlook sync remain a separate integration milestone. The UI must say **request submitted, pending approval**; it must not imply that a calendar invitation was created.

## Current implementation to replace

- `useCalendarDemo.ts` saves requests and blocks to `atbp_calendar_demo_v1` in browser `localStorage`.
- `DiscoverySessionForm.tsx` saves the full unfinished form to `discovery-session-form` in `localStorage` and adds only a summary to the demo queue.
- `calendar-demo.ts` contains the fixed dates, slots, conflict rules, and sample data. The admin Calendar changes demo statuses and blocks locally.
- `discovery_sessions` exists in `supabase/schema_new.sql`, but its `scheduled/conducted/cancelled` lifecycle and fields do not represent the current pending/approved/rejected scheduler. The current form does not use it. `/api/discovery/send` only sends an email.
- Middleware verifies an admin login for `/admin/*`, but the Calendar's admin-versus-editor check is in the client. New API routes need their own server-side role checks because middleware excludes `/api/*`.

## Data model and migration

Create a migration under `supabase/migrations/` with dedicated scheduler tables, leaving the older `discovery_sessions` records untouched until they are audited. Use one source of truth for public and admin views:

| Table | Main fields | Purpose |
| --- | --- | --- |
| `scheduler_requests` | ID, created/updated times, status (`pending`, `approved`, `rejected`, `cancelled`), meeting type, booking mode (`timed`, `quick_all_day`, `multiple_days`), start/end **Manila dates**, fixed start time or null, full validated client/project/venue details, decision actor/time/reason, version | The complete request and its workflow. Pending and approved requests reserve availability. |
| `scheduler_blocks` | ID, date, fixed start time, reason, created/removed actor and times | Admin-managed blocked starts. Use soft removal for history. |
| `scheduler_settings` | Singleton row with timezone, allowed weekdays, fixed starts, durations, seven-day lead, six-month horizon, and multiple-day trailing hold | Server-owned configuration. Seed with today's hard-coded policy. Settings may be read-only in the first release. |
| `scheduler_audit` | ID, actor, action, request/block ID, before/after summary, timestamp | Trace approvals, rejections, and block changes. |

Store date-only booking choices as Manila calendar dates, and store event timestamps as UTC `timestamptz`. Preserve the three current starts (10:00, 14:00, 19:00), online Tuesday–Thursday, quick meet-up Wednesday–Friday, multiple-day meet-up on any day of the week, seven-day lead, and exclusion of the sixth future month. Preserve the existing same-day and overnight conflict graph, and the three-working-day hold after a multiple-day meet-up. Keep the current illustrative 60-minute meet-up duration explicitly marked as provisional until the real policy is confirmed.

Before migration, query the live `discovery_sessions` table for existing rows and identify any genuine upcoming commitments. Import verified commitments into the new reservation model through a one-time, reviewed script; never infer that old `cancelled` or `conducted` values mean `rejected`. Do **not** import the three seeded demo visitors or automatically upload arbitrary browser `localStorage` records.

## Access control

1. Enable RLS on every new scheduler table. Only authenticated users whose `admin_users.role` is `superadmin` or `admin` can select request details, blocks, settings, and audit history. Both roles can approve/reject and manage blocks. Editors have no access. No direct anonymous select or write policy exposes the request tables.
2. Require a valid Supabase session and check the role from `admin_users` on every `/api/admin/calendar/**` handler. Do not trust `useAdminAuth`, a browser-supplied role, or `NEXT_PUBLIC_GATE_PASS` as production authorization. Return 401/403 as appropriate.
3. Keep public availability and submission behind `/api/calendar/**` handlers. The availability response contains anonymized occupied dates and starts used to render available/unavailable flags, with no visitor names, emails, request IDs, reasons, or Outlook details. Public submission accepts only fields allowed by the schema and creates a pending request through a server-only operation.
4. Make database write functions the final authority: restrict execute grants, use a fixed search path in privileged functions, and check admin identity inside admin mutation functions. Keep the service-role key server-only. Gate-pass mode can render a UI preview locally, but cannot bypass production RLS or create privileged scheduler changes.
5. Add a server-side role guard to the `/admin/calendar` page (or a calendar-specific server layout), in addition to hiding the sidebar link and client controls for editors.

## Availability and concurrent writes

Move the policy from `calendar-demo.ts` into one server/database implementation used for availability, submission, and admin block mutations. Keep pure formatting utilities in the client. The public date and slot grid fetches availability from `/api/calendar/availability?month=YYYY-MM&type=...&mode=...` and refreshes after mutations, on focus, and before confirmation.

Create a transactional Postgres function for booking submission. It validates the Manila date, horizon, meeting type, booking mode, full date span, and all conflict rules **again** at write time. It takes a transaction-scoped scheduler advisory lock (a single global lock is adequate for initial booking volume), checks pending/approved reservations and active admin blocks, and inserts the pending request before releasing the lock. Admin block creation takes the same lock and refuses a block that conflicts with an active request. This prevents two visitors or an admin and visitor from accepting incompatible choices after reading the same availability snapshot. The API returns a clear `409` when a choice was taken during submission.

Keep pending requests reserved until an admin acts; do not introduce an expiry without a separate product decision. Approval changes status but does not reserve additional time, because pending already holds it. Rejection releases the hold. Use a version or expected-status condition so simultaneous admin decisions cannot silently overwrite each other.

## Application changes

1. Add typed server services for availability, request creation, admin request listing/details, status decisions, blocks, and settings. Validate inputs at the route boundary with the existing discovery schema, extended for the persisted request shape. Return consistent loading, error, and conflict responses.
2. Replace `useCalendarDemo` in `DiscoverySessionForm.tsx` and `AdminCalendarClient.tsx` with API-backed hooks. The public form submits the **full validated intake** once, receives a persisted request ID and pending status, then displays an accurate confirmation. Admin changes refetch shared data. Optional Supabase Realtime can be added after correctness is established; refetch on focus and after mutations is the baseline.
3. Replace demo sample data and reset controls with real empty states. Keep weekly policy display, request filters, request detail, approve/reject actions, and manual slot blocking. Wire these to the new endpoints. Show the decision actor/time where useful.
4. Remove scheduler use of both `atbp_calendar_demo_v1` and `discovery-session-form`. Keep the anonymous public form in React state until it is submitted; anonymous draft persistence needs a separate token-based design if desired later. On cutover, ignore old browser demo keys so they cannot appear as live bookings.
5. Retire or repurpose `/api/discovery/send` so it cannot create a second email-only booking path. Send the existing admin submission email only **after** the database commit; an email failure must leave the saved request pending and visible to admins, with a stored failure state. Visitor and decision emails can follow when a verified sender and retry worker are configured. The booking response must never claim an invitation was sent unless that actually happened.
6. Keep Microsoft 365 shown as disconnected until Graph availability and event creation are implemented. Do not present the Supabase migration as Outlook synchronization.

## Delivery order

1. **Schema and authorization:** inventory existing rows, add migration and RLS/functions, seed policy, verify role matrix and direct table access.
2. **Server operations:** implement availability, atomic submission, admin list/details, decisions, and block APIs; test concurrent conflicts and date boundaries.
3. **Public cutover:** switch the form and calendar grid to API data, persist complete pending requests, remove browser persistence and demo language.
4. **Admin cutover:** show shared requests and blocks, enforce server role access, remove sample reset, and refresh after changes.
5. **Notifications and rollout:** make post-commit mail reliable, review any legacy commitments, deploy migration before the app change, then verify end-to-end on staging and production.

## Acceptance checks

- The same request and block are visible to superadmin and admin accounts in different browsers; an editor and an unauthenticated caller cannot retrieve details or mutate data, including by calling APIs directly.
- Online, quick meet-up, all-day, and multiple-day availability match the current policy at the seven-day and six-month boundaries. Pending/approved hold time; rejected/cancelled release it. Same-day, overnight, and trailing working-day conflicts work in either submission order.
- Two simultaneous conflicting submissions yield one pending request and one `409`; admin block creation cannot race a booking into an invalid shared schedule.
- Full client/project/venue details survive refresh and are visible only to authorized admins. Public availability contains no personal data.
- Failed email delivery does not delete a request or turn pending into approved. No real booking is represented as a Microsoft/Teams invitation while Microsoft 365 is disconnected.
- Run `npm run typecheck`, focused schema/API tests, a role/RLS test against a Supabase test database, and browser tests for the public and admin flows.
