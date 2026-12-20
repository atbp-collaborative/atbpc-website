# Consolidated turnover and test seeds

These are standalone SQL Editor files, prepared for manual execution. Generating
them does not connect to or change Supabase. Each file contains the complete
application reset, current schema, migrations, RLS, buckets, and its seed.

- `turn-over/turn-over.sql`: client turnover, with all approved bundled defaults,
  Marchie Borja using the anonymous avatar, and exactly one published dummy project.
- `test/test.sql`: a separate test environment, with the same CMS/reference defaults
  plus fictional people, projects, inquiries, and calendar records.

**Choose one file. Do not run both in sequence. Each destroys the previous data.**

## Reset scope

Each file drops and recreates the entire `public` schema, including any custom
tables/functions there, and deletes **all Supabase Auth users** in the project.
Old admin profiles, sessions linked to deleted users, application records, project
media records, submissions, bookings, and audit records are removed. Existing
policies on `storage.objects` and `storage.buckets` are removed and application
Storage policies are recreated.

Before SQL, you must empty and delete **every Storage bucket**, including any
non-website buckets. Both SQL files refuse to run while bucket/object metadata
remains. Neither file deletes Storage metadata to simulate physical file deletion.
[Supabase requires the Storage API/dashboard for deletion](https://supabase.com/docs/guides/storage/management/delete-objects).

The scripts rebuild the four application buckets: public `portfolio-media` and
private `career-documents`, `partner-documents`, and `proposal-documents`. The
private buckets enforce the current PDF restrictions and intake access policies.

This is a complete **application rebuild**, not a Supabase project factory reset.
Supabase-managed schemas (`auth`, `storage`, `extensions`, `realtime`, etc.),
database roles, migration history, Auth configuration, secrets, Edge Functions,
and project configuration remain. Other custom schemas are not dropped; inventory
them separately if this client project hosts another application. Do not drop
Supabase-managed schemas: they are required for the platform to function.

## Approved turnover contents

These are repository defaults, not a snapshot of later edits in a live CMS.

| Area | Seeded defaults |
| --- | --- |
| Manage Content: Navigation Cards | 20 cards across all 7 hubs, images, copy, tags, links, ordering, and initial page subtitles |
| Manage Content: Page Visibility | 21 published site pages with default titles/subtitles and hero images where supplied |
| Manage Content: Services | 3 services and 13 accordion sections |
| Manage Content: Processes | 3 philosophies, 9 stage groups, 21 stages with deliverables and durations |
| Manage General Info | Contact/address/socials, privacy policy, legal notices, career privacy, and builder/consultant/supplier conditions |
| Manage Roles | 47 studio roles, 4 career tracks, 6 project contribution roles; Marchie's primary role and category assignments |
| People reference data | 11 license types |
| Project reference data | 3 categories, 9 typologies, 5 contract types |
| Other website defaults | 5 homepage slides, homepage slogans/subtext, studio writeups, people footer; 8 `site_settings` keys total |
| Manage People | Only Marchie Teodoro Borja, existing bundled biography and 3 affiliations, `/images/avatars/avatar-portrait-fallback.svg`; no template contact details |
| Manage Projects | Only `turnover-demo-project`, titled **Sample Project — Replace Before Launch**, published, unfeatured, with a local placeholder cover |
| Calendar | Default settings in Asia/Manila; no requests, blocks, or audit rows |
| Inboxes and accounts | Empty submissions, empty admin profiles, zero Auth users; no preset password |

The dummy project is explicitly fictional and has no contributor association to
Marchie. Replace it with an approved project or archive it before launch.
The anonymous people image and all CMS/default project images are shipped in
`public/images`; no developer Supabase URL or previous upload is required.
Copy the full website and its `public/images` directory to the client deployment.

The legal/policy/contact copy is the existing bundled website content. Have the
owner review it as part of handover; this seed does not independently verify it.

## Test contents

The test file includes the same CMS/reference setup and local images. Its
operational fixtures are explicitly fictional and use reserved `example.test`
email addresses and placeholder phone numbers:

- 6 people, including a draft and a separated employee, each with an anonymous
  avatar and a fictional credential. Marchie is not seeded in test.
- 18 projects: 2 for each of the 9 typologies, covering all 3 categories,
  schematic/ongoing/completed statuses, 9 published and 9 draft projects,
  featured flags, placeholder covers, and contributor relationships.
- 5 career applications covering all statuses and all 3 program types.
- 12 partner applications: all 3 variants crossed with all 4 statuses.
- 5 proposals covering every proposal status.
- 4 future calendar requests covering all statuses and all 3 booking modes,
  1 unavailable slot, and 4 synthetic audit entries. Sample dates are relative
  to execution day and align with the configured public weekdays.
- Test contact details, test privacy/legal/career copy, and a test studio writeup.

No real files or fake downloadable PDFs are inserted. Test uploads/downloads and
file purging by submitting actual test PDFs through the website. No Auth accounts
are inserted; create your test superadmin through the normal setup flow. Running
SQL fixtures directly does not send notification emails.

## Run tomorrow: exact order

1. Back up any database data and Storage files you may need. Verify the **client's
   project name and project reference** in the Supabase dashboard. Stop the website,
   scheduled jobs, and every other writer; keep them stopped through SQL completion.
   Auth user deletion is project-wide, and Storage deletion is permanent.
2. Open **Storage** in that project. For **each** bucket, empty its contents using
   the dashboard, wait until deletion finishes, then delete the bucket itself.
   Repeat until no buckets remain. If cleanup fails or remains in progress, stop
   and finish it before proceeding. Use the Storage API if the dashboard cannot
   complete the cleanup. SQL is not an alternative for deleting the actual files.
3. Open **SQL Editor → New query** on the client's primary database. Select the
   **postgres** role. Open either `supabase/turn-over/turn-over.sql` (client handover)
   or `supabase/test/test.sql` (test environment) in your code editor. Copy the
   **entire file**, including `BEGIN`, `COMMIT`, and the final verification query.
4. Paste into the new SQL Editor query and click **Run**. Accept the dashboard's
   destructive-query confirmation. Do not select and run individual fragments.
   Do not run `schema_new.sql`, the migrations, or any older seed/reset afterwards;
   the selected file already includes everything it needs.
5. Inspect the final result grid against the table below. If SQL fails, stop and
   read the error before retrying. The database reset and seed share one transaction;
   errors before `COMMIT` roll them back. If the editor says the transaction is
   aborted, run `ROLLBACK;` before retrying the entire file. A timeout or lost
   connection can leave an uncertain outcome: inspect tables/buckets before retrying.
   Deleted Storage files are never restored by a SQL rollback. To intentionally
   rebuild again, first empty/delete the four recreated buckets again.
6. Configure the website with the **client's** `NEXT_PUBLIC_SUPABASE_URL`,
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and private `SUPABASE_SERVICE_ROLE_KEY`.
   Set `NEXT_PUBLIC_DATA_SOURCE=supabase`, `NEXT_PUBLIC_SITE_URL` to the actual website origin,
   `NEXT_PUBLIC_GATE_PASS=false`, and `NEXT_PUBLIC_ALLOW_DUMMY_FALLBACK=false`.
   Set a private `ADMIN_TURNOVER_CODE`; never expose it in a `NEXT_PUBLIC_` variable.
   Configure the email-provider/server variables required by the app. No SQL file
   changes these environment variables or Supabase Auth/email configuration.
7. In Supabase Auth, configure email/password signup, email delivery, the website
   origin, and the allowed `/api/auth/callback` redirect URL. Restart the website.
   Visit `/admin/login/turn-over`, enter the private turnover code, and create the
   first superadmin with the owner's email and chosen password. Follow email
   verification, then sign in at `/admin/login` and complete authenticator setup.
   Marchie's directory entry does **not** grant login access.
8. Check the public pages, Manage Content, Manage General Info, Manage Roles,
   Marchie's avatar, and the sample project. Confirm that the turnover inboxes and
   calendar are empty. Replace/archive the published dummy project before launch.

| Verification result | Turnover | Test |
| --- | ---: | ---: |
| people | 1 | 6 |
| projects | 1 | 18 |
| published_projects | 1 | 9 |
| studio_roles | 47 | 47 |
| tracks | 4 | 4 |
| site_settings | 8 | 8 |
| career_applications | 0 | 5 |
| partner_applications | 0 | 12 |
| proposals | 0 | 5 |
| calendar_requests | 0 | 4 |
| auth_users | 0 | 0 |
| buckets | 4 | 4 |

Zero Auth users is expected **before** first-superadmin setup. The SQL files also
assert essential CMS/reference counts before committing, so an incomplete seed
does not silently succeed.

## Maintaining the consolidated files

Regenerate both artifacts after changing the source schema/defaults:

```powershell
node scripts/build-consolidated-seeds.mjs
node scripts/build-consolidated-seeds.mjs --check
```

The generator embeds `schema_new.sql`, the October 21 RBAC and navigation/settings
upgrades, the December 14 scheduler, December 19 calendar sessions, and all three
December 20 intake/calendar upgrades. Earlier people/services/role-visibility/media
schema upgrades are already incorporated in `schema_new.sql`; the obsolete people
migration is not replayed because it references the removed project-role sort column.
The founder and CMS content come from `seed_job_roles_only.sql`; licenses,
project roles, general info and slides come from `seed_new.sql`. Test operations
and the single turnover project are embedded by the generator.

New migrations must be added to the generator in dependency order. SQL Editor
execution does not register these as new Supabase CLI migration-history entries.
Do not later replay legacy migrations blindly against this rebuilt database.
