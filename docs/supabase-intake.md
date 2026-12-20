# Public intake persistence

Apply `supabase/migrations/20261220_supabase_public_intake.sql` to the configured Supabase project before deploying this change. It is additive and preserves existing business tables and records. The baseline schema files include the new columns; the migration must still run to install the access policies.

| Form | Table | Private storage bucket |
| --- | --- | --- |
| Proposal | project_proposals | proposal-documents |
| Career programs | career_applications | career-documents |
| Builder, consultant, supplier | partner_applications | partner-documents |

The public forms post multipart data to `/api/intake/{proposal,application,partnership}`. Server routes validate the current form schema and actual PDF bytes, enforce the combined 4 MiB document limit, map category/typology/role selections to foreign keys, upload documents, and insert the submission. Failed inserts clean up uploaded files. No file contents are stored in JSON columns. `intake_details` preserves the full validated form with file metadata; `intake_files` records the private object paths; normalized business columns stay queryable.

Admin lists, dashboard counts, signed downloads, and deletion use authenticated `/api/admin/intake/...` routes. Admins and superadmins must complete MFA to read submissions; only superadmins can delete. Signed download links expire after 60 seconds. If document cleanup fails after deletion, the API returns a warning and logs the affected paths for administrator cleanup.

Proposal Requests, Applications, and Partner Applications each offer Download ZIP on submission rows and in the details view. Archives use `YYMMDD_Type_LastName.zip`, containing `YYMMDD Type LastName/Document Type/original-filename.pdf`. The date is the submission date in Asia/Manila; type is Proposal, StudioRegular, Internship, Apprenticeship, Builder, Consultant, or Supplier. Proposals use the first principal decision-maker's surname; other forms use the applicant or representative surname. Missing surnames fall back to a submission ID prefix. Document folders use readable labels, unsafe filename characters are replaced, and collisions within a folder receive numbered suffixes. Submissions without uploaded documents have a disabled row download button; shared-folder links are not fetched into archives. Storage paths remain unchanged.

Unsubmitted forms exist only in React memory and are cleared on reload. Existing browser-only submissions are not imported automatically. Compatibility caches used by older admin selectors are transient memory, and admin UI preferences are synchronized to Supabase. There is no browser-persistent form or file fallback.

The `SUPABASE_SERVICE_ROLE_KEY` is used only in server code for public inserts, private uploads, and cleanup. Never expose it through a `NEXT_PUBLIC_` variable. The migration blocks direct browser inserts into the intake tables and document buckets so submissions must pass server validation.

Discovery sessions continue using the existing Supabase scheduler. Its explicit development preview remains transient memory.

## Storage cleanup

Apply `supabase/migrations/20261220_intake_storage_cleanup.sql` after the public intake migration before deploying the storage cleanup feature. The additive migration preserves submissions and file metadata and installs the server-only download logging function.

Admins and superadmins who completed MFA can open **Supabase storage cleanup** from the dashboard (`/admin/storage-cleanup`). It lists all submissions with uploaded file metadata, including purged submissions; external shared-folder links do not occupy Supabase storage and are excluded. Original file counts and sizes remain visible after purge.

All Download ZIP buttons use `POST /api/admin/intake/{kind}/{id}/zip`. The server fetches every original document, creates the same deterministic ZIP and CSV summary, and atomically records the administrator ID and timestamp in `files_download_history`, updating `files_downloaded_at`. Failed preparations are not logged. This records ZIP preparation and delivery initiation, not confirmation that a browser saved it. Historical downloads before this migration cannot be inferred and show as not downloaded.

`POST /api/admin/intake/{kind}/{id}/purge` requires an existing logged ZIP download. The confirmation asks the administrator to verify their saved copy. Purge removes only object paths belonging to that submission in its configured private document bucket, preserving the row, details, metadata, and download history. It records purge time and administrator ID. Downloads are blocked once purge starts. Partial storage or database failures remain retryable through the purge action; a completion notice appears only after storage removal and the status update succeed. Purged files cannot be downloaded again.
