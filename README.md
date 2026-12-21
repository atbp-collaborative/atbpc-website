<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# ATBP Collaborative Website

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure credentials in `.env.local` (e.g. `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`).
3. Seed the database and images (see [Database Setup & Seeding](#database-setup--seeding)).
4. Run the app:
   ```bash
   npm run dev
   ```

## Automated form tests

Install dependencies with `npm install`, then install the test browser once with `npx playwright install chromium`.

| Command | What it checks |
| --- | --- |
| `npm run test:forms` | 31 validation scenarios across proposal, partner, career, and discovery forms. |
| `npm run test:forms:browser` | Public form rendering, blocked incomplete submissions, proposal draft persistence, and rejected/accepted local proposal submissions on desktop and mobile Chromium. Starts a local server on port 3100. |
| `npm run test:forms:all` | Both suites in one command. |
| `npm run test:forms:browser:ui` | Interactive Playwright runner for repeating or debugging browser scenarios. |

Browser tests use a fresh browser context for each scenario. The successful proposal case creates an intake record only in that isolated browser's local storage. The tests do not create calendar bookings or send requests to the form APIs. Test code lives in `tests/forms` and `tests/browser`; add a row or test case there for each new scenario. Failed browser runs retain traces and screenshots in `test-results/` (ignored by Git).

To test an already-running site, set `FORMS_TEST_BASE_URL` to its base URL before running the browser suite. Only use a trusted test environment because these tests navigate to the configured site.

---

## Database Setup & Seeding

The complete database schema, security policies, role permissions, CMS collections, and seed records are consolidated into a single clean SQL file:
[`supabase/clean_database_reset.sql`](supabase/clean_database_reset.sql)

### 1. Seed Database Schema & Data
1. Open your [Supabase Dashboard](https://supabase.com/dashboard).
2. Navigate to the **SQL Editor**.
3. Copy and paste the contents of [`supabase/clean_database_reset.sql`](supabase/clean_database_reset.sql) and click **Run**.
4. This drops and recreates the public schema, configures all tables and indexes, establishes storage buckets (`portfolio-media`) and RLS policies, and populates all initial records with zero dependency errors.

Project media orientation is included in the reset file and the schema-only files. The separate [`supabase/seed_new.sql`](supabase/seed_new.sql) also adds the orientation column when missing, backfills known bundled images, and seeds their portrait/landscape classifications. No separate orientation migration is required for either seed path.

### 2. Seed Storage Images & Media
Upload all local seed images (`supabase/seed-images/`) into your Supabase `portfolio-media` storage bucket:
```bash
npm run seed:storage
```
