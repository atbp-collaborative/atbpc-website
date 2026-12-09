# Office 365 calendar and OneDrive integration — implementation plan

## Goal and current state

Replace the public Cal.com booking embed with an ATBPC scheduler backed by Microsoft 365 Calendar. Add a standalone **Calendar** link in the admin sidebar. Admins can review visitor requests, approve or reject them, edit availability, and trigger a calendar sync. Connect OneDrive to the existing intake workflow through the same server-side Graph integration.

The website uses Next.js 15, Supabase Auth/Postgres, and Resend. The discovery page previously embedded `@calcom/embed-react` for `atbpcollaborative/discovery-meeting` and `atbpcollaborative/meet-up`; the native scheduler UI now appears on the public route by default, while the package remains installed. The online copy says **30 minutes maximum** and **Microsoft Teams**. The `discovery_sessions` table exists, but `/api/discovery/send` only emails the form; it does not persist it. The existing OneDrive button in admin intake is disabled and intake records currently live in browser localStorage.

## UI-first boundary

**Start with interface work only. No Microsoft account, Graph credentials, database migration, email delivery, or live booking is needed for the first milestone.** The standalone admin Calendar and native public scheduler use deterministic browser-local demo data. The admin can explore pending/approved/rejected requests, approve/reject demo entries, change demo availability, and see occupied times disabled for both online and meet-up sessions. The public route displays the native scheduler by default and states below it that example times cannot create real bookings. The Cal.com embed is removed from the page; its package remains installed. The Calendar shows Microsoft 365 as disconnected. The OneDrive control remains disconnected until its integration works.

## Decisions and data flow

1. **Identity and access.** Register a single-tenant Microsoft Entra application for the calendar service. Use server-only application authentication, preferably a certificate or workload identity in production. Scope calendar access to a dedicated booking mailbox using Exchange Online application RBAC. Keep Graph credentials out of the browser. Admin endpoints require the existing Supabase admin/superadmin role; public endpoints expose only availability and booking submission.
2. **Sources of truth.** Extend the existing `discovery_sessions` table for booking requests, approval status, Graph event IDs, and sync state; add separate availability and audit tables. Outlook is authoritative for external busy times and accepted meeting events. The public page combines configured working hours, local reservations, and current Outlook free/busy. It never exposes Outlook event names or visitor details. A public status lookup uses an unguessable booking token.
3. **Availability and reservation.** Maintain event types for online and meet-up, their duration, lead time, booking horizon, buffers, weekly hours, date overrides, blackout dates, timezone (`Asia/Manila` by default), and pending-hold expiry. Store slot boundaries as UTC timestamps. On submission, validate all fields and recheck availability on the server; use a database overlap constraint/transaction so concurrent visitors cannot reserve the same time. Pending requests hold the slot until approved, rejected, cancelled, or expired. A stale or unavailable Graph connection must stop new live bookings rather than promise a slot that cannot be verified.
4. **Approval and Microsoft event creation.** On approval, recheck Graph free/busy, then create an Outlook event with an idempotency `transactionId`. Add the visitor as an attendee; for online sessions request a Teams meeting and save its join URL. Save the Graph event ID and sync result before showing the request as approved. If Graph creation succeeds but local persistence fails, a reconciliation job finds the event by correlation ID and repairs the record. Rejection releases the hold and sends a clear response to the visitor. Record admin identity, timestamps, and error states.
5. **Sync.** A future manual sync action will refresh Outlook events/free/busy, check mapped booking changes, and display last success/error. Use Graph change notifications for timely updates, renew subscriptions before expiry, and use calendar-view delta sync plus a periodic reconciliation job to recover missed notifications. External Outlook events block public slots. Changes to website-managed Outlook events update the local record or flag an admin-visible conflict. Sync never silently overwrites a visitor request.
6. **OneDrive.** Add a separate, explicitly connected OneDrive scope for the existing intake workflow. Use delegated `Files.ReadWrite` for a connected organization account and a designated folder, with encrypted server-side token storage and refresh; do not use a tenant-wide file permission merely to upload intake documents. Move intake records/file bytes out of localStorage before enabling **Sync to OneDrive**. Store drive item IDs and sync state in Supabase. Treat file export, retry, duplicate prevention, and permission failure as first-class states.
7. **Notifications.** Booking submission returns **pending approval**, not a confirmed invitation. Send admin and visitor emails after the booking row is committed; send approval, rejection, cancellation, and sync failure notifications as applicable. Email failure must not erase or misrepresent the saved booking.

## Cal.com settings to migrate

The package exposes two event links, month-view layout, theme/brand styling, name/email prefills, and the booking-success callback. It does **not** contain the Cal.com account's availability, buffers, lead time, minimum notice, booking horizon, or meet-up duration. Capture these from the Cal.com account or export before cutover. Set up the new scheduler with equivalent event rules, online Teams behavior, meet-up venue requirements and charges notice, and existing visual tokens. The UI preview uses an illustrative meet-up duration and one shared schedule for both event types, as requested; confirm the live duration and hours before cutover.

## Proposed changes

| Change Description | Route | Files Affected | Type |
| --- | --- | --- | --- |
| Add deterministic demo event types, availability, requests, and occupied slots with browser-local interactions for interface review. Keep demo state separate from production booking records. | UI preview | `src/lib/calendar/calendar-demo.ts`; `src/hooks/admin/useCalendarDemo.ts` | NEW |
| Build standalone Calendar page with a full-width shared scheduler, demo request queue, status filters, request details, approve/reject interactions, availability settings, and disconnected Microsoft 365 state. Rejected requests appear only under Rejected. | `/admin/calendar` | `src/app/admin/calendar/**`; `src/components/admin/calendar/**` | NEW |
| Add **Calendar** as a top-level sidebar link with a divider before Content Management; show it to admin/superadmin and keep editor access consistent with existing RBAC. | `/admin/*` | `src/components/admin/AdminSidebar.tsx` | MODIFY |
| Add a native slot-picker component for the discovery-page preview. The form's meeting-type dropdown controls the scheduler; occupied slots are disabled for both session types. Demonstrate the pending-request flow without sending a real booking. | `/contact/case-study-house/discovery-session` | `src/components/forms/DiscoverySession/CalendarPreview.tsx` | NEW |
| Display the native scheduler on the public route by default and disable each modal's Done button until its required fields are valid. | `/contact/case-study-house/discovery-session` | `src/components/forms/DiscoverySessionForm.tsx`; `src/components/forms/DiscoverySession/{ClientDetailsModal,ProjectDetailsModal,MeetupVenueModal}.tsx`; `src/lib/forms/discovery.schema.ts` | MODIFY |
| Extend `discovery_sessions`; add event-type/availability, Graph connection/sync, and audit tables, RLS, and a database overlap guard. | Database | `supabase/migrations/<timestamp>_office365_scheduler.sql` | NEW |
| Add server-only Graph authentication, calendar free/busy/event/sync adapter, OneDrive adapter, and booking service with retry/idempotency handling. | Server | `src/lib/microsoft-graph/*`; `src/services/supabase/discovery-bookings.service.ts` | NEW |
| Add public availability, booking request, and booking status endpoints with input validation and rate limiting. | `/api/calendar/availability`, `/api/calendar/bookings` | `src/app/api/calendar/**` | NEW |
| Replace the email-only booking submission path and validate native slot selection. | `/api/discovery/send` | `src/app/api/discovery/send/route.ts`; `src/lib/forms/discovery.schema.ts` | MODIFY |
| Add admin booking approval/rejection, availability settings, connection status, and manual sync endpoints; authorize each operation server-side. | `/api/admin/calendar/**` | `src/app/api/admin/calendar/**` | NEW |
| Add Graph webhook validation/lifecycle endpoint and scheduled subscription renewal/reconciliation endpoint with authenticated job invocation. | `/api/microsoft/notifications`, `/api/jobs/calendar-sync` | `src/app/api/microsoft/**`; `src/app/api/jobs/calendar-sync/route.ts` | NEW |
| Wire the native slot picker to real availability and booking APIs; show taken slots disabled, submit pending requests, and display the actual saved status. Preserve existing discovery form sections and styling. | `/contact/case-study-house/discovery-session` | `src/components/forms/DiscoverySessionForm.tsx`; `src/components/forms/DiscoverySession/*`; `src/services/api.service.ts` | MODIFY |
| Remove the unused Cal.com embed. | Build | `src/components/forms/DiscoverySession/CalComEmbed.tsx` | DELETE |
| Persist intake records and file metadata in Supabase. | `/admin/proposal-requests`, `/admin/applications`, `/admin/partner-applications` | `supabase/migrations/<timestamp>_intake_files.sql` | NEW |
| Add OneDrive connection and upload endpoints. | `/api/admin/onedrive/**` | `src/app/api/admin/onedrive/**` | NEW |
| Transfer actual intake file bytes and enable the existing sync action with progress/error states. | `/admin/proposal-requests`, `/admin/applications`, `/admin/partner-applications` | `src/components/admin/intake/**` | MODIFY |
| Document tenant setup, required roles/consent, environment variables, webhook/job URLs, credential rotation, and cutover/rollback. | Operations | `docs/office365-integration.md` | NEW |
| Add server-only configuration placeholders and link the setup guide. | Operations | `.env.example`; `README.md` | MODIFY |

## Delivery sequence

1. **UI preview, no Microsoft access required:** build the standalone admin Calendar, native discovery-session scheduler, reusable slot components, and deterministic local demo data. Demo approval/rejection and availability edits update the public route in the same browser. No database writes, Graph calls, or invitation emails occur in this milestone. The public route clearly identifies the scheduler as a demo.
2. **Website booking foundation:** extend Supabase, add server-side availability/reservation APIs, authorization, rate limits, notifications, and overlap protection. Move the native UI from demo state to persistent bookings after end-to-end verification.
3. **Live Microsoft calendar, once access is available:** configure Entra and the booking mailbox; implement Graph free/busy, approval-to-event creation, Teams links, webhooks, delta reconciliation, manual sync, and connection health.
4. **OneDrive, once access is available:** persist intake records and files, connect the designated drive/folder, enable sync, and verify retries and access control.
5. **Live cutover:** compare Cal.com event rules and upcoming bookings, import or account for existing commitments, enable real booking through the native flow, and monitor sync and booking errors. Keep the Cal.com package installed until its settings and any remaining uses have been reviewed.

## Verification and acceptance

- **UI milestone:** admin Calendar is a standalone link with a divider before Content Management; demo requests can move through pending/approved/rejected states; occupied times block both meeting types; the public route shows the native scheduler and demo/disconnected status. Real booking remains unavailable until the server and Microsoft connection are complete.
- Public slots match configured hours in Manila time; external Outlook events and pending/approved local requests appear unavailable. Two simultaneous requests cannot reserve the same slot.
- The admin Calendar link is always outside accordions; authorized admins can approve/reject and see each request, Graph state, and sync timestamp. Unauthorized users cannot access those endpoints.
- Approval creates exactly one Outlook event and Teams link for online sessions; repeated approval/retries do not duplicate it. Rejection/expiry releases the slot. Outlook edits, cancellations, missed webhooks, and Graph outages reconcile visibly.
- Demo data supports review of the complete UI without Microsoft credentials and cannot send invitations or write to Graph. Live mode never silently falls back to demo data.
- OneDrive sync transfers actual file bytes, stores the returned drive item IDs, retries safely, and does not expose access tokens or unrelated files.
- Run `npm run typecheck` and `npm run build`; exercise booking, overlap, approval/rejection, sync recovery, role checks, and OneDrive upload in a test tenant before production cutover.

## Inputs needed for live connection

None for the UI milestone. Later, an Entra tenant administrator must provide or configure the tenant/app IDs, booking mailbox, admin consent and mailbox-scoped permission, production credential, and webhook/renewal job hosting. We also need the exact Cal.com event-type settings (especially meet-up duration and working hours), the target OneDrive account/folder, and a decision on how long a pending request reserves a slot. These can be supplied when integration starts.

## Microsoft references

- [Free/busy via `getSchedule`](https://learn.microsoft.com/en-us/graph/api/calendar-getschedule?view=graph-rest-1.0)
- [Create calendar event, Teams option, and transaction ID](https://learn.microsoft.com/en-us/graph/api/user-post-events?view=graph-rest-1.0)
- [Calendar-view delta synchronization](https://learn.microsoft.com/en-us/graph/delta-query-events)
- [Outlook change notifications](https://learn.microsoft.com/en-us/graph/outlook-change-notifications-overview)
- [Application RBAC for Exchange Online](https://learn.microsoft.com/en-us/graph/auth-limit-mailbox-access)
- [Microsoft Entra application credentials](https://learn.microsoft.com/en-us/entra/identity-platform/how-to-add-credentials)
- [OneDrive small-file upload and permissions](https://learn.microsoft.com/en-us/graph/api/driveitem-put-content)
