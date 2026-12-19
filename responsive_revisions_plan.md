# Responsive revisions — continuation implementation plan

## Approach
Preserve and review the existing uncommitted implementation. Complete missing behavior and fix regressions before final verification. Do not overwrite unrelated work or apply database changes to a remote instance.

## Ownership and parallel workstreams
| Owner | Deliverable | Exclusive edit ownership |
| --- | --- | --- |
| Lead | Shared layout, breakpoints, navigation, hero timing, people/category responsive carousels; integration and final checks | globals.css; global/*; lib/navigation/*; blocks/*; studio/our-people/*; primitives/skeletons/*; plan and verification notes |
| Project/media agent | Review project detail responsive sizing/video and orientation-aware carousels; complete persistence/schema support | app/works/[slug]/*; app/actions/admin-mutations.ts; app/admin/projects/*; components/admin/ImageManagerField.tsx; lib/images/server-image-optimizer.ts; services/supabase/projects.service.ts; types.ts; supabase SQL/migrations |
| Forms agent | Review and complete discovery/proposal/contact/career/partner requirements and relevant form checks | components/forms/*; components/calendar/*; components/modals/EmergencyContactModal.tsx; app/contact/*; tests/forms/*; tests/browser/public-forms.spec.ts |

One capacity slot remains available for nested delegation. Each assigned agent may delegate a clearly independent subset within its ownership, passing on delegation authorization; depth is capped at two levels below lead. Agents must explicitly transfer child file ownership and review children's changes. Shared component edits remain with the designated owner. Report any ownership conflicts before editing.

## Implementation checklist
- Confirm hero interval is 6000ms; wide content expands across requested routes.
- Tablet landscape uses drawer; category carousel is horizontal on portrait tablets; people carousel uses mobile vertical behavior on portrait tablets.
- Project detail grows images at laptop and larger sizes, preserves desktop video presentation, fits video on smaller views, rounds CTAs; portrait media switches gallery to uniform-height continuous scrolling with 5px gaps, with classification persisted in Supabase.
- Discovery calendar visible immediately; proposal validation follows displayed mobile/desktop groups, scope chips removed, confirmation copy improved.
- Contact CTAs red/rounded and fill tablet landscape width; career document trigger matches portfolio field with concise label; emergency modal copy removed.
- Partner fields align at start on laptop+ while bottom CTAs align with message textarea bottom.

## Verification
Review diffs against every requirement, run TypeScript and relevant automated tests, then production build if environment permits. Use existing browser tooling/tests to verify responsive behavior when available. Fix failures within scope and report environment limitations accurately. No remote schema application or deployment is implied.

## Completion and review
- Lead reviewed and integrated both agents' work. Project/media agent retained the tightly coupled gallery/upload/schema work; forms agent retained the form review. Neither delegated further. Exclusive file ownership avoided editing conflicts.
- Project/media review fixed preservation of orientation on the alternate media save path and typed its fields. Forms review replaced component-name keys with stable section IDs. Lead added an accessible drawer close label and responsive browser regression coverage.
- Confirmed hero interval is 6000ms; requested content width caps removed; tablet navigation and category/people responsive behavior verified.
- Validation: 58 unit tests pass; production build and TypeScript pass; 14 desktop/mobile form browser checks plus two navigation runs and two additional portrait-tablet checks pass against the production build in installed Edge. Image classification checked for portrait, landscape, square, EXIF rotation, and all 12 seeded images.
- Development-server browser runs showed hydration/startup failures; equivalent production-build checks passed. Temporary Edge configuration and extra output directories were removed.
- Production build completed with Supabase DNS/fetch warnings in the restricted environment. Live Supabase data and schema application were not verified. Apply supabase/migrations/20261219_project_media_orientation.sql before deploying admin saves that use orientation. No remote database mutation or deployment performed.

## Authorized migration follow-through
User approved proceeding with the prepared orientation migration. Determine available authenticated database access, inspect the live column, apply only the orientation migration atomically, and verify the column/classification results. Keep all other migrations and deployments out of this operation.
- Migration follow-through is blocked on authenticated SQL access: no Supabase/PostgreSQL CLI, database URL/password, or installed Supabase connector is available. Application API keys alone do not grant SQL migration access. Suggested the Supabase connector, whose apply_migration and execute_sql tools can complete application and verification. No remote schema changes have been made.

## Local seed consolidation (supersedes remote migration follow-through)
User requested keeping all changes in seed files, with no Supabase connection. Lead owns this small, coupled update: make seed_new.sql include the orientation column upgrade and existing seeded-image backfill, keep clean_database_reset.sql and schema-only files consistent, preserve orientation in the seed generator, and validate seeded classifications against local image dimensions. No remote database operations are required or planned.
- Completed local seed consolidation: seed_new.sql now includes the column upgrade and known-image backfill; clean_database_reset.sql already includes the schema and classified media inserts. Schema-only files remain consistent. Seed generation emits orientation metadata (NULL when unknown), and storage URL rewriting preserves the appended field for both new and legacy row formats. README documents both seed paths without requiring a separate orientation migration.
- Verification passed: both seeds use identical classified media inserts; all three schema definitions include the constraint; every bundled image classification/backfill matches its decoded dimensions (12 images); generator syntax and URL rewriting checks pass; TypeScript and diff whitespace checks pass. SQL was not executed against a database, and no Supabase connection or remote change was made.

## Contact-info CTA theme accent follow-up
Lead owns the two CTA class edits in contact-info/page.tsx. Remove their fixed rose background and hover overrides so the shared filled Button uses the existing theme-aware space-sparkle accent (#634746 light, #466263 dark). Verify both overrides are removed and the shared button/theme definitions supply the colors. This small styling change needs no shared component edits or delegation.
