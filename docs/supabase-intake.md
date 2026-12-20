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
