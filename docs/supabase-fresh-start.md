# Fresh start with website content, reference data, and Marchie Borja

For the consolidated **schema rebuild** and the separate turnover/test datasets,
use [the new seed instructions](../supabase/README-seeds.md). The workflow below
is the older data-only reset that preserves an already migrated schema.

These files are prepared for manual use. Creating them does not change Supabase.
The configured project is `kobptyhaxwpgujipwvbk`; verify the project in Supabase
before running anything destructive.

## Result

- All website content, people, projects, submissions, bookings, audit records,
  settings, admin profiles, and Supabase Auth accounts are removed.
- Current `roles` and `tracks` records remain. Tracks are required by job roles.
- Missing standard job roles and tracks are restored, along with 3 project
  categories, 9 typologies, 5 contract types, and the Architect (RLA) license.
- Marchie Teodoro Borja is restored as Principal Architect & Founder, with his
  existing biography, license number, and three affiliations. His photo uses
  `/images/avatars/avatar-portrait-fallback.svg`. Template contact details and
  project involvements are not restored.
- The complete bundled navigation, services, and processes are restored:
  21 site-page records, 20 navigation cards across all 7 hubs, 3 service offerings,
  13 service accordion sections, 3 process philosophies, 9 stage groups, and
  21 process stages. Descriptions, tags, links, deliverables, durations, and
  display order are included, with the bundled records published.
- These content images use `/images/...` paths shipped in `public/images`, so
  they work after Storage cleanup and on a different client's Supabase project.
- Tables, functions, RLS policies, migration history, and Storage bucket settings remain.
- The scheduler gets one default settings row so it can initialize without demo bookings.
- Storage cleanup removes actual files from the four website buckets, including
  private submission PDFs. Other buckets are untouched. Auth removal is project-wide.
- No superadmin password or Auth/admin account is seeded. Marchie's people entry
  is a directory profile and does not grant login access.
- Projects must show zero rows and people must show one row (Marchie) in the
  reset's verification result. Other people and demo projects are not restored.
  Demo fallback is disabled by default; keep `NEXT_PUBLIC_ALLOW_DUMMY_FALLBACK=false`
  in deployed environments too. The admin lists always read the database.

This resets an existing migrated database. It does not drop or rebuild the schema.
Do not use `clean_database_reset.sql` or `seed_new.sql`: they insert demo content.
Do not use `clean_schema_only.sql`: it drops the schema and does not retain current migrations.

## Run through package.json

The npm commands use the same SQL files described below. No SQL needs to be pasted
into the dashboard when using these commands.

Add `SUPABASE_ACCESS_TOKEN` to `.env.local` (keep it server-only). Generate a token
for this project with database read/write permissions at
[Supabase Access Tokens](https://supabase.com/dashboard/account/tokens).
The SQL runner uses the [Management API](https://supabase.com/docs/reference/api/v1-run-a-query);
the existing service-role key handles Storage cleanup. They are separate credentials.

Preview the complete plan without making network requests or changing data:

```powershell
npm run supabase:reset
```

When ready, stop the website and other writers, then execute the complete reset:

```powershell
npm run supabase:reset -- --apply --project-ref kobptyhaxwpgujipwvbk
```

It checks SQL access first, empties the four website buckets, then runs the database
reset and baseline seed together in one transaction. Both SQL files include the
same repeatable baseline seed, so the reset also works on its own. A failed SQL preflight
prevents file cleanup. A failed Storage cleanup prevents database changes. A failed
SQL transaction rolls back the database/Auth reset and seed, but files already
deleted remain deleted. If a network timeout occurs during SQL execution, inspect
the database before retrying; the server may have completed the transaction.

To restore missing baseline data without resetting anything, preview and then
apply (the existing command name is retained):

```powershell
npm run supabase:seed:roles
npm run supabase:seed:roles -- --apply --project-ref kobptyhaxwpgujipwvbk
```

`npm run supabase:reset:storage` previews bucket cleanup; the same `--apply` and
`--project-ref` flags execute it separately. `npm run test:reset` runs the workflow
tests with mocks; it never connects to Supabase.

After the complete reset, follow the first-superadmin instructions below. Set
`NEXT_PUBLIC_GATE_PASS=false`, configure the private `ADMIN_TURNOVER_CODE`, and set
`NEXT_PUBLIC_SITE_URL` to the website origin before restarting the website.

## Manual alternative: run in order

1. Stop the website and any other writers while resetting, including the public
   first-time setup page. Keep them stopped until all steps finish. A Storage
   cleanup cannot be rolled back by the subsequent SQL transaction.
2. From this workspace, preview the Storage target (read-only):

   ```powershell
   node --env-file=.env.local scripts/reset-website-storage.mjs
   ```

3. When ready to permanently remove uploads, run:

   ```powershell
   node --env-file=.env.local scripts/reset-website-storage.mjs --apply --project-ref kobptyhaxwpgujipwvbk
   ```

   This uses the local service-role key without printing it. It empties the buckets
   through Supabase Storage's API and keeps their configuration. If it fails,
   stop and resolve the failure before running SQL. You can also empty these four
   buckets in the Supabase Storage dashboard. Do not delete `storage.objects` rows
   with SQL; that does not delete the actual files.
4. Open the intended project's SQL Editor. Paste and run the complete contents of
   `supabase/reset_data_keep_roles.sql`. It clears public application tables other
   than `roles` and `tracks`, deletes all Auth users, then restores required
   reference data and Marchie's profile with the default avatar in one transaction.
   It also restores the bundled navigation, services, process stages, and site pages.
   The reset aborts if website Storage objects remain. Any SQL failure rolls back
   database/Auth changes; earlier file deletions remain permanent.
5. To restore baseline data without a reset, paste and run
   `supabase/seed_job_roles_only.sql` in the SQL Editor (the legacy filename is
   retained). It adds missing job roles, tracks, project options, the Architect
   license, Marchie's profile and affiliations, and all bundled navigation cards,
   services, process stages, and their site pages. Existing records, including
   custom roles and profile fields, are preserved, except Marchie's photo is
   explicitly set to the default avatar. Re-running does not duplicate his
   affiliations. This step is optional immediately after the updated reset.
6. In `.env.local` and the deployment environment, set `NEXT_PUBLIC_GATE_PASS=false`,
   configure a private `ADMIN_TURNOVER_CODE`, and set `NEXT_PUBLIC_SITE_URL` to the
   actual website origin. Do not put the turnover code in a `NEXT_PUBLIC_` variable.
   Restart the website after changing these values.

## First superadmin setup

The existing `/admin/login/turn-over` page provides first-time setup:

1. Ensure email/password signup and email delivery are configured in Supabase Auth.
   Allow the website's `/api/auth/callback` URL in Auth's redirect URL settings.
2. Visit `/admin/login/turn-over` and enter the private `ADMIN_TURNOVER_CODE`.
3. Enter the owner's email and chosen password. The app creates the superadmin
   profile and sends a verification email. Verify within 15 minutes.
4. Sign in at `/admin/login` and complete authenticator-based two-factor setup.
   A confirmed superadmin closes the turnover page to further first-time setup.

The setup page is available before login; the turnover code protects account
creation. Keep that code private and only reopen the site when ready to set up.
There is no pre-created superadmin account to log into after the reset.

The local gate-pass setting was enabled when these files were prepared. That mode
can display the dashboard without a real Supabase login, which explains why a
protected API can still return 401. Disable it for actual admin testing.

Both reset and seed now restore the project options needed to create projects.
After running either file, reload the project admin page. On a fresh reset the
verification query should report 3 categories, 9 typologies, 5 contract types,
one Marchie profile, three Marchie credentials, and zero projects or accounts.
Deleted category image URLs and other website content are not restored.

The navigation/service/process counts should be 20 cards, 3 services,
13 accordion sections, 3 philosophies, 9 stage groups, and 21 stages on a fresh
reset. Existing databases can contain additional custom records. Re-seeding
inserts missing content and preserves edits to existing records.

## Using the seed on the client's PC

Copy the entire website project, including `public/images` and
`supabase/seed_job_roles_only.sql`. The seed is standalone SQL: all records are
embedded in that file, and it does not read localStorage, import another SQL
file, or depend on the developer's Supabase project or uploaded CMS images.

On an existing migrated database, paste the entire seed file into that client's
Supabase SQL Editor and run it. For a new Supabase project, install
`supabase/schema_new.sql` and the applicable migrations first. Update the app's
environment variables for the client's project, then restart/reload the app.
The seed's final query reports the restored row counts. A reset is not required
to restore this content.

The seed restores the bundled website copy; it preserves rows already present
in the destination database. It does not export later edits from another
database. Homepage slides, other site settings, and demo projects are not part
of this content seed.

## Upload and link seed images on the client's PC

After running the SQL seed, use the existing image-seeding command from the
website project folder. Copy `supabase/seed-images` and `public/images` with the
project and install its npm dependencies. Configure the client's
`NEXT_PUBLIC_SUPABASE_URL` and server-only `SUPABASE_SERVICE_ROLE_KEY` in
`.env.local`. Do not copy the developer's credentials to the client's project.
This command uses the Storage and database APIs and does not require a
`SUPABASE_ACCESS_TOKEN`.

Preview the matching database records and uploads without changing anything:

```powershell
npm run seed:storage:preview
```

Upload the images and link the resulting public URLs:

```powershell
npm run seed:storage
```

The command restores category hero images and links the images used by site
pages, navigation cards, services, processes, and existing homepage slides or
project image records. It accepts both the SQL seed's local `/images/...` paths
and older `portfolio-media` Storage URLs. It uploads each referenced image once
to the configured project's `portfolio-media` bucket, then links matching rows
to that project's URLs. It creates the public bucket if missing.

Marchie's default avatar remains unchanged; stock people portraits are not
uploaded. Unreferenced demo images are not uploaded and no content records are
created by this command. Images not found in `supabase/seed-images/cms` are
resolved from `public/images` when available.

All database reads and local file reads complete before uploads start. All
uploads complete before database URLs change. Upload/link failures exit with
an error, and a rerun resumes using the current database values. It also checks
that a row's image has not changed while uploads were running. The preview
requires database read access, but makes no Storage or database changes.

`supabase/seed_project_reference_data.sql` remains available for restoring only
project options; it does not restore Marchie. Use the baseline seed above when
both are needed.

The project admin form loads these options from Supabase and prevents saving
when setup is missing or options fail to load. Category/typology choices for
proposals also depend on these records. Configure additional licenses and other
reference tables separately as needed.
