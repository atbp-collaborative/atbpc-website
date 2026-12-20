-- ATBPC: reset an EXISTING, migrated website database for first-time setup.
-- DESTRUCTIVE: clears website data and ALL Supabase Auth accounts.
-- Preserves current job roles, their tracks, schema, functions, policies,
-- migrations, and Storage bucket configuration. Restores baseline reference data
-- and Marchie Borja's profile with the default avatar, navigation cards, services,
-- process stages, and their site pages. No demo projects or accounts.
-- FIRST empty website Storage buckets using scripts/reset-website-storage.mjs.
-- Run manually in the intended project's Supabase SQL Editor, as postgres.
-- See docs/supabase-fresh-start.md. Do not run the older clean reset scripts.

BEGIN;
SET LOCAL lock_timeout = '10s';

DO $$
DECLARE
  targets text;
  role_count bigint;
  track_count bigint;
BEGIN
  IF to_regclass('public.roles') IS NULL OR to_regclass('public.tracks') IS NULL
    OR to_regclass('public.admin_users') IS NULL THEN
    RAISE EXCEPTION 'Expected an existing ATBPC schema. Install schema_new.sql and current migrations first.';
  END IF;

  -- Clearing storage.objects directly would leave the actual files behind.
  -- Require the Storage API cleanup to have finished before touching records.
  IF EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id IN (
    'portfolio-media', 'career-documents', 'partner-documents', 'proposal-documents'
  )) THEN
    RAISE EXCEPTION 'Website files remain. Empty the four website Storage buckets through the Storage API first.';
  END IF;

  SELECT count(*) INTO role_count FROM public.roles;
  SELECT count(*) INTO track_count FROM public.tracks;

  -- All application tables live in public. Leave extension-owned tables alone.
  -- One TRUNCATE handles inter-table FKs; no CASCADE into preserved tables.
  SELECT string_agg(format('%I.%I', n.nspname, c.relname), ', ' ORDER BY c.relname)
    INTO targets
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relispartition
    AND c.relname NOT IN ('roles', 'tracks')
    AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass
      AND d.objid = c.oid AND d.deptype = 'e');

  IF targets IS NOT NULL THEN
    EXECUTE 'TRUNCATE TABLE ' || targets || ' RESTART IDENTITY';
  END IF;

  -- Supabase's Auth foreign keys remove identities, factors, and sessions.
  -- Any failure aborts the transaction; do not silently skip account removal.
  DELETE FROM auth.users;

  -- Required singleton configuration, not a booking or demo submission.
  IF to_regclass('public.scheduler_settings') IS NOT NULL THEN
    EXECUTE 'INSERT INTO public.scheduler_settings (id) VALUES (1)';
  END IF;

  IF (SELECT count(*) FROM public.roles) <> role_count
    OR (SELECT count(*) FROM public.tracks) <> track_count THEN
    RAISE EXCEPTION 'Role preservation failed; rolling back';
  END IF;
  IF EXISTS (SELECT 1 FROM public.admin_users) OR EXISTS (SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'Admin/Auth cleanup incomplete; rolling back';
  END IF;
  IF EXISTS (SELECT 1 FROM public.projects) OR EXISTS (SELECT 1 FROM public.people) THEN
    RAISE EXCEPTION 'Projects/people cleanup incomplete; rolling back';
  END IF;
  RAISE NOTICE 'Cleanup complete. Preserved % job roles and % tracks. Restoring baseline data next.', role_count, track_count;
END;
$$;

-- BEGIN BASELINE SEED
INSERT INTO public.tracks (id, code, name, track_type, required_hours, governing_body, description, sort_order) VALUES
('PROF', 'PROF', 'Professional Practice', 'professional', NULL, 'PRC / BOA / Internal', 'Full-time licensed and experienced studio professionals directing design, engineering, and construction.', 10),
('INTERN_CHED_240', 'INT-CHED', 'Curriculum-based Architecture Intern', 'internship', 240, 'CHED CMO No. 104, Series of 2017', 'Academic internship for undergraduate architecture students completing curriculum requirements.', 20),
('INTERN_VOC', 'INT-VOC', 'Vocational Technical Intern', 'internship', 300, 'TESDA', 'Vocational technical hands-on internship for National Certificate (NC) holders.', 30),
('APPRENTICE_ALE_3840', 'APP-ALE', 'Diversified Architectural Experience (ALE)', 'apprenticeship', 3840, 'PRC-BOA', 'PRC-mandated 3,840 logbook hours under registered and licensed architects qualifying for the ALE.', 40)
ON CONFLICT DO NOTHING;

INSERT INTO public.roles (id, role_code, role_title, category, track_id, department, role_description, role_visibility, sort_order) VALUES
('role-hroa-02', 'HROA-02', 'Administrative Assistant', 'managers', 'PROF', 'Admin Team (Finance, Marketing, Coordination)', 'Supports document tracking, meeting minutes, client correspondence, and studio coordination schedules.', 'public', 0),
('role-hroa-03', 'HROA-03', 'Administrative Officer', 'managers', 'PROF', 'Admin Team (Finance, Marketing, Coordination)', 'Oversees day-to-day administrative logistics, vendor records, and corporate regulatory compliance filings.', 'public', 10),
('role-hroa-04', 'HROA-04', 'Associate Administrator', 'managers', 'PROF', 'Admin Team (Finance, Marketing, Coordination)', 'Manages financial documentation, payroll interfaces, corporate records, and internal client accounting operations.', 'public', 20),
('role-hrdt-03', 'HRDT-03', 'Junior Architect', 'designers', 'PROF', 'Production Team (Design & Technical)', 'Produces architectural working drawings, 3D visualization studies, and municipal permit application packages.', 'public', 30),
('role-hrdt-05', 'HRDT-05', 'Junior Designer', 'designers', 'PROF', 'Production Team (Design & Technical)', 'Assists with spatial mockups, mood boards, color specifications, and interior layout documentation.', 'public', 40),
('role-hrdt-06', 'HRDT-06', 'Junior Engineer', 'builders', 'PROF', 'Production Team (Design & Technical)', 'Coordinates structural and MEPFS drawings against architectural blueprints and assists with engineering estimates.', 'public', 50),
('role-hrdt-07', 'HRDT-07', 'Senior Architect', 'designers', 'PROF', 'Production Team (Design & Technical)', 'Leads design package development, technical detailing, code compliance verification, and client design reviews.', 'public', 60),
('role-hrdt-08', 'HRDT-08', 'Senior Designer', 'designers', 'PROF', 'Production Team (Design & Technical)', 'Directs bespoke joinery design, finish palettes, lighting integration, and spatial sequencing.', 'public', 70),
('role-hrdt-09', 'HRDT-09', 'Senior Engineer', 'builders', 'PROF', 'Production Team (Design & Technical)', 'Conducts engineering structural reviews, MEPFS clash detection, and construction technical support.', 'public', 80),
('role-hrdt-10', 'HRDT-10', 'Project Manager', 'managers', 'PROF', 'Production Team (Design & Technical)', 'Supervises critical path milestones, budget allocations, contractor coordination, and handover schedules.', 'public', 90),
('role-hrgm-01', 'HRGM-01', 'Helper', 'builders', 'PROF', 'Construction Team (Supervision, Manpower)', 'Performs general site assistance, materials staging, safety housekeeping, and tradesperson support.', 'public', 100),
('role-hrgm-02', 'HRGM-02', 'General Specialist', 'builders', 'PROF', 'Construction Team (Supervision, Manpower)', 'Executes versatile construction tasks across concrete, masonry, rough carpentry, and site finishing works.', 'public', 110),
('role-hrgm-03', 'HRGM-03', 'Skilled Specialist', 'builders', 'PROF', 'Construction Team (Supervision, Manpower)', 'Specializes in high-precision trades including custom formwork, polished screed, metal joinery, and tiling.', 'public', 120),
('role-hrgm-04', 'HRGM-04', 'Skilled Operator', 'builders', 'PROF', 'Construction Team (Supervision, Manpower)', 'Operates heavy and specialized machinery including concrete mixers, hoist systems, and fabrication tools safely.', 'public', 130),
('role-hrgm-05', 'HRGM-05', 'Site Foreman', 'builders', 'PROF', 'Construction Team (Supervision, Manpower)', 'Directs on-site daily manpower, enforces quality control and OH&S standards, and reports directly to Project Managers.', 'public', 140),
('role-hrgm-06', 'HRGM-06', 'Construction Manager', 'managers', 'PROF', 'Construction Team (Supervision, Manpower)', 'Directs overall jobsite operations, subcontractor trade contracts, logistical staging, and progress inspections.', 'public', 150),
('role-int-ched', 'INT-CHED', 'Curriculum-based Architecture Intern', 'designers', 'INTERN_CHED_240', 'Apprenticeship & Academic Programs', 'Structured internship under CHED CMO No. 104, Series of 2017 focusing on design research, drafting, and studio mentorship.', 'public', 160),
('role-int-voc', 'INT-VOC', 'Vocational Technical Intern', 'builders', 'INTERN_VOC', 'Vocational Training Programs', 'Hands-on technical production internship for National Certificate (NC) holders reinforcing carpentry, steel, and site skills.', 'public', 170),
('role-app-ale', 'APP-ALE', 'Diversified Architectural Experience Apprentice', 'designers', 'APPRENTICE_ALE_3840', 'Apprenticeship & Academic Programs', 'PRC-mandated 3,840 logbook hours under registered and licensed architects covering contract documents, site supervision, and design.', 'public', 180),
('role-int-pm', 'INT-PM', 'Project Management & Coordination Intern', 'managers', 'INTERN_CHED_240', 'Studio Operations & Management', 'Assists senior project managers with site procurement scheduling, bill of quantities review, and subcontractor tracking.', 'public', 190),
('role-app-eng', 'APP-ENG', 'Site Engineering Apprentice', 'builders', 'INTERN_CHED_240', 'Construction Directorate', 'Field trainee gaining hands-on exposure to structural concrete pours, rebar inspection, and MEPFS rough-in verification.', 'public', 200),
('role-bld-01', 'BLD-01', 'General Building Contractor', 'builders', 'PROF', 'Partner Builder Directorate', 'PCAB-licensed prime contractors executing ground-up residential, commercial, and institutional building projects.', 'public', 210),
('role-bld-02', 'BLD-02', 'Architectural Fit-Out & Joinery Specialist', 'builders', 'PROF', 'Partner Builder Directorate', 'Fabricators and contractors specializing in bespoke millwork, cabinetry, acoustic paneling, and interior turn-key fit-outs.', 'public', 220),
('role-bld-03', 'BLD-03', 'Structural Steel & Concrete Framing Contractor', 'builders', 'PROF', 'Partner Builder Directorate', 'Contractors specializing in heavy structural steel erection, cast-in-place post-tensioned concrete, and foundation piling.', 'public', 230),
('role-bld-04', 'BLD-04', 'MEPFS Contractor', 'builders', 'PROF', 'Partner Builder Directorate', 'Certified trade specialists for mechanical HVAC, electrical substations, sanitary master plumbing, and fire suppression systems.', 'public', 240),
('role-bld-05', 'BLD-05', 'Specialized Modular & Pod Construction Partner', 'builders', 'PROF', 'Partner Builder Directorate', 'Prefabricated bathroom pods, modular timber frames, and off-site assembly construction partners.', 'public', 250),
('role-bld-06', 'BLD-06', 'Facade, Enclosure & Curtain Wall Contractor', 'builders', 'PROF', 'Partner Builder Directorate', 'Specialists in double-glazed curtain walls, sun louver systems, ACP cladding, and weather-sealed building envelopes.', 'public', 260),
('role-bld-07', 'BLD-07', 'Civil Works & Site Infrastructure Contractor', 'builders', 'PROF', 'Partner Builder Directorate', 'Earthwork excavation, retaining walls, stormwater drainage, roadway paving, and civil utilities development.', 'public', 270),
('role-cst-01', 'CST-01', 'Structural Engineering Consultant', 'builders', 'PROF', 'Engineering & Specialist Consultants', 'Licensed Civil/Structural Engineers providing structural analysis, seismic resilience simulations, and foundation calculations.', 'public', 280),
('role-cst-02', 'CST-02', 'MEPFS Engineering Consultant', 'builders', 'PROF', 'Engineering & Specialist Consultants', 'Professional Mechanical, Electrical, and Sanitary Engineers preparing signed and sealed MEPFS design schematics.', 'public', 290),
('role-cst-03', 'CST-03', 'Environmental & Sustainability Consultant', 'designers', 'PROF', 'Engineering & Specialist Consultants', 'Advisors on LEED/BERDE green certification, passive shading orientation, carbon accounting, and rainwater harvesting.', 'public', 300),
('role-cst-04', 'CST-04', 'Geology & Geotechnical Engineering Consultant', 'builders', 'PROF', 'Engineering & Specialist Consultants', 'Soil boring test specialists, slope stability analysts, and seismic liquefaction assessment experts.', 'public', 310),
('role-cst-05', 'CST-05', 'Acoustics Engineering Consultant', 'designers', 'PROF', 'Engineering & Specialist Consultants', 'Sound isolation, reverberation control, and audio-visual spatial acoustic engineering specialists.', 'public', 320),
('role-cst-06', 'CST-06', 'Lighting Design Consultant', 'designers', 'PROF', 'Engineering & Specialist Consultants', 'Architectural lighting design specialists sculpting daytime/nighttime illuminance, luminaire schedules, and circadian scenes.', 'public', 330),
('role-cst-07', 'CST-07', 'Quantity Surveying & Cost Management Consultant', 'managers', 'PROF', 'Engineering & Specialist Consultants', 'Independent cost managers offering third-party bill of quantities, tender analysis, and milestone payment auditing.', 'public', 340),
('role-cst-08', 'CST-08', 'Facade & Building Physics Consultant', 'designers', 'PROF', 'Engineering & Specialist Consultants', 'Thermal envelope modeling, wind tunnel pressure testing, and fenestration moisture-proofing specialists.', 'public', 350),
('role-cst-09', 'CST-09', 'Heritage & Urban Planning Consultant', 'designers', 'PROF', 'Engineering & Specialist Consultants', 'Conservation architects and urban planners advising on historic restoration protocols and municipal master plans.', 'public', 360),
('role-stu-01', 'STU-01', 'Principal Architect & Founder', 'designers', 'PROF', 'Studio Directorate', 'Founding leadership championing studio design philosophy, architectural license governance, and master planning.', 'superadmin', 370),
('role-stu-02', 'STU-02', 'HR & Finance Director', 'managers', 'PROF', 'Corporate Operations', 'Oversees organizational personnel pipelines, financial allocations, compliance, and partnership administration.', 'public', 380),
('role-stu-03', 'STU-03', 'Technical Director & Partner', 'builders', 'PROF', 'Technical Directorate', 'Oversees MEPFS system integration, master plumbing, code verification, and high-precision technical delivery.', 'public', 390),
('role-stu-04', 'STU-04', 'Lead Architectural Designer', 'designers', 'PROF', 'Design Studio', 'Spearheads schematic massing, concept design narratives, material articulation, and residential studio projects.', 'public', 400),
('role-stu-05', 'STU-05', 'Construction & Site Operations Head', 'builders', 'PROF', 'Construction Directorate', 'Coordinates field construction managers, quality benchmarks, safety compliance, and site manpower deployment.', 'public', 410),
('role-stu-06', 'STU-06', 'Senior Interior Architect', 'designers', 'PROF', 'Interior Architecture Studio', 'Curates interior spatial zoning, bespoke furniture fabrication, and high-end residential interior detailing.', 'public', 420),
('role-stu-07', 'STU-07', 'Landscape & Environmental Planner', 'designers', 'PROF', 'Environmental Design Practice', 'Integrates endemic tropical flora, biophilic courtyards, terrain contours, and storm mitigation landscapes.', 'public', 430),
('role-stu-08', 'STU-08', 'Senior Structural & Civil Consultant', 'builders', 'PROF', 'Engineering Directorate', 'Leads structural framing design, foundation systems, seismic load calculations, and site soil evaluation.', 'public', 440),
('role-stu-09', 'STU-09', 'MEPFS Engineering Director', 'builders', 'PROF', 'Engineering Directorate', 'Supervises mechanical air conditioning, clean power distribution, clean water supply, and life safety systems.', 'public', 450),
('role-stu-10', 'STU-10', 'Senior Quantity Surveyor', 'managers', 'PROF', 'Cost & Estimating', 'Directs detailed bills of quantities, subcontractor payment certificates, value engineering, and variance tracking.', 'public', 460)
ON CONFLICT DO NOTHING;

INSERT INTO public.project_categories (id, name, tagline, sort_order) VALUES
('Shelter', 'Shelter', 'for the way you live', 1),
('Livelihood', 'Livelihood', 'where passion takes form', 2),
('Community', 'Community', 'we share & communicate', 3)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.project_typologies (id, category_id, name, description, sort_order) VALUES
('tiny-living', 'Shelter', 'Tiny Living', 'Compact, high-efficiency micro-dwellings and optimized tropical living spaces.', 10),
('multi-generational', 'Shelter', 'Multi-Generational', 'Cohesive, flexible residential compounds accommodating multi-tier family living.', 20),
('vacation-homes', 'Shelter', 'Vacation Homes', 'Tranquil retreat residences and tropical lifestyle estates focused on nature immersion.', 30),
('food-and-beverage', 'Livelihood', 'Food & Beverage', 'Specialty cafes, restaurants, and experiential culinary retail environments.', 40),
('retail-and-lifestyle', 'Livelihood', 'Retail & Lifestyle', 'Bespoke brand boutiques, concept stores, and commercial lifestyle spaces.', 50),
('workspaces', 'Livelihood', 'Workspaces', 'Collaborative corporate offices, agile production studios, and tech headquarters.', 60),
('shared-spaces', 'Community', 'Shared Spaces', 'Civic hubs, communal pavilions, and neighborhood activity center architecture.', 70),
('shared-places', 'Community', 'Shared Places', 'Urban parks, multi-use public grounds, and pedestrian gathering places.', 80),
('sacred-structures', 'Community', 'Sacred Structures', 'Chapels, contemplative sanctuaries, and heritage spiritual assemblies.', 90)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.contract_types (id, code, name, service_tier, contract_model, description, sort_order) VALUES
('comprehensive-design', 'SCOPE-COMP-DESIGN', 'Comprehensive Design Services', 'comprehensive', 'Design-Build (Turnkey)', 'End-to-end design covering architectural, structural, MEPFS, and statutory permits.', 10),
('comprehensive-management', 'SCOPE-COMP-MGMT', 'Comprehensive Management Services', 'comprehensive', 'Construction Management', 'Critical path oversight, procurement direction, and subcontractor supervision.', 20),
('building-construction', 'SCOPE-BUILD-CONST', 'Building Construction Services', 'construction', 'Turnkey Construction', 'Ground-up general contracting, civil works, and turn-key structural execution.', 30),
('piecework-interiors', 'SCOPE-PIECE-INT', 'Architectural Interiors & Detailing', 'piecework', 'Unit-Rate Deliverables', 'Bespoke interior fit-out, joinery detailing, and material finish schedules.', 40),
('consultation-retainer', 'SCOPE-CONSULT-RETAIN', 'Consultation & Retainer Services', 'consultation', 'Strategic Advisory Retainer', 'Ongoing architectural consulting, portfolio feasibility, and client-rep audits.', 50)
ON CONFLICT (id) DO NOTHING;

-- Architect license used by Marchie's profile and the people editor.
INSERT INTO public.licenses (id, title, abbreviation, sort_order) VALUES
('lic-arch', 'Architect', 'RLA', 10)
ON CONFLICT DO NOTHING;

-- Restore the existing founder profile with the local default avatar.
-- Template email, phone, and portfolio URL are intentionally omitted.
-- On an existing profile, preserve all fields except the requested avatar.
INSERT INTO public.people (
    id, first_name, middle_name, last_name, pseudonym, pronouns, titles,
    primary_role_id, track_id, categories, professional_license_title, license_number,
    short_bio, full_bio, profile_photo_url,
    date_of_hiring, date_of_separation, is_currently_hired, is_draft, display_order
) VALUES
('marchie-borja', 'Marchie', 'Teodoro', 'Borja', 'Marchie', 'He/Him', 'Arch.', 'role-stu-01', 'PROF', '{"designers","managers","builders"}'::text[], 'RLA', '0054827', 'Licensed Architect, UAP Makati Chapter Member, and Lecturer. Specialist in interdisciplinary design studies.', 'Marchie Teodoro Borja is a registered, licensed, and recognized professional Filipino architect by the Professional Regulation Commission (PRC) - Board of Architecture. He is an active member in good standing with the Integrated and Accredited Professional Organization of Architects (IAPOA) under the United Architects of the Philippines (UAP) Makati Chapter.

A proud graduate of National University-Manila with extensive specialization in Interdisciplinary Design Studies from the prestigious SoFA Design Institute. Beyond full-time practice, he serves as an Industry Professional Lecturer and Faculty Member across various CHED-recognized universities, fostering local design culture. His design philosophy fundamentally embraces structural efficiency, spatial poetry, and cultural truth.', '/images/avatars/avatar-portrait-fallback.svg', '2020-01-15'::date, NULL, TRUE, FALSE, 0)
ON CONFLICT (id) DO UPDATE SET profile_photo_url = EXCLUDED.profile_photo_url
WHERE public.people.profile_photo_url IS DISTINCT FROM EXCLUDED.profile_photo_url;

-- Credentials have generated UUIDs, so check person/title to avoid duplicates.
INSERT INTO public.person_credentials (person_id, title, description, sort_order)
SELECT seed.person_id, seed.title, seed.description, seed.sort_order
FROM (VALUES
('marchie-borja', 'National University-Manila Alumnus', 'Earned a Bachelor of Science in Architecture, establishing foundational expertise in sustainable planning and structural tectonics.', 0),
('marchie-borja', 'SoFA Design Institute Alumnus', 'Completed specialized coursework in Interdisciplinary Design Studies, bridging spatial poetry and modern furniture craft.', 10),
('marchie-borja', 'Active Member, United Architects of the Philippines (Makati Chapter)', 'Regular contributor to continuing professional development forums and collaborative regional architectural workshops.', 20)
) AS seed(person_id, title, description, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.person_credentials existing
  WHERE existing.person_id = seed.person_id AND existing.title = seed.title
);
-- BEGIN WEBSITE CONTENT SEED
-- Complete bundled navigation, service content, and process stages.
-- Uses images shipped in public/images, independent of Supabase Storage.
-- Insert missing records only; preserve client edits on subsequent runs.
-- site_pages
INSERT INTO public.site_pages (id, title, subtitle, hero_image_url, is_draft) VALUES
('services-hub', 'our services', 'Discover our flexible contract types and comprehensive architectural capabilities tailored to your project scale and scope.', '/images/studio_services_img_1785469964556.jpg', FALSE),
('process-hub', 'our process', 'Purpose-built responses for one-of-a-kind briefs', '/images/studio_process_img_1785469980353.jpg', FALSE),
('contact-hub', 'contact & channels', 'Inquiries, physical visits, collaborations and careers', '/images/contact_headquarters_img_1785470005846.jpg', FALSE),
('case-study-house', 'the case study house', 'explore case study house project types and collaborative offerings', '/images/contact_case_study_house_img_1785469986420.jpg', FALSE),
('grow-with-us', 'grow with us', 'careers, apprenticeships & internships', '/images/studio_people_img_1785469993286.jpg', FALSE),
('partner-with-us', 'partner with us', 'trade contractors, engineering specialists & material suppliers', '/images/production_drawings_1783495233053.jpg', FALSE),
('works', 'gawâ', 'a curated portfolio of shelter, livelihood, and community architecture across the Philippines.', '/images/hero_modern_villa_1783495183350.jpg', FALSE),
('studio/our-services/comprehensive-services', 'comprehensive services', 'full-lifecycle architectural design, technical engineering, & turnkey delivery', '/images/hero_modern_villa_1783495183350.jpg', FALSE),
('studio/our-services/piecework-services', 'piecework services', 'targeted architectural, engineering, or modular consulting scopes', '/images/studio_services_img_1785469964556.jpg', FALSE),
('studio/our-services/consultation-retainer-services', 'consultation & retainer services', 'on-call technical advisory, peer reviews, and ongoing design management', '/images/production_drawings_1783495233053.jpg', FALSE),
('studio/our-process/designing-with-values', 'designing with values', 'purpose-driven spatial concepts anchored in environmental & social context', '/images/contact_case_study_house_img_1785469986420.jpg', FALSE),
('studio/our-process/managing-with-integrity', 'managing with integrity', 'uncompromising fiscal clarity, transparent procurement & rigorous oversight', '/images/contact_headquarters_img_1785470005846.jpg', FALSE),
('studio/our-process/building-with-culture', 'building with culture', 'synthesizing regional craftsmanship with modern architectural technology', '/images/studio_process_img_1785469980353.jpg', FALSE),
('contact/case-study-house/discovery-session', 'schedule a discovery session', 'for project intake, site feasibility & spatial planning consultations', '/images/studio_services_img_1785469964556.jpg', FALSE),
('contact/case-study-house/request-a-proposal', 'request a proposal', 'for official cost estimates and formal project proposals', '/images/production_drawings_1783495233053.jpg', FALSE),
('contact/case-study-house/contact-info', 'studio hours & location', 'headquarters, physical visits, interactive map & contact coordinates', '/images/contact_headquarters_img_1785470005846.jpg', FALSE),
('contact/grow-with-us/apprenticeship-programs', 'apprenticeship programs', 'for on-the-job training requirements & licensure mentorship', '/images/studio_people_img_1785469993286.jpg', FALSE),
('contact/grow-with-us/regular-programs', 'regular programs', 'for licensed architects, project directors & design practitioners', '/images/production_drawings_1783495233053.jpg', FALSE),
('contact/partner-with-us/supplier', 'suppliers', 'for material suppliers & trade product specifications', '/images/kiosk_coffee_bar_1783495252161.jpg', FALSE),
('contact/partner-with-us/consultant', 'consultants', 'for engineering & specialty technical consultants', '/images/contact_headquarters_img_1785470005846.jpg', FALSE),
('contact/partner-with-us/builder', 'builders', 'for trade contractors & specialty builders', '/images/studio_process_img_1785469980353.jpg', FALSE)
ON CONFLICT (id) DO NOTHING;

-- navigation_cards
INSERT INTO public.navigation_cards (hub_id, card_key, title, tagline, subtext, tags, image_url, target_href, sort_order, is_draft) VALUES
('case-study-house', 'discovery', 'schedule a discovery session', 'intake, spatial goals & consultation', 'for project intake, site feasibility & spatial planning consultations', ARRAY['Project Intake', 'Design Brief', 'Spatial Requirements'], '/images/studio_services_img_1785469964556.jpg', '/contact/case-study-house/discovery-session', 10, FALSE),
('case-study-house', 'request-proposal', 'request a proposal', 'project scoping & preliminary quotations', 'for official cost estimates and formal project proposals', ARRAY['Quotations', 'Project Scoping', 'Proposals'], '/images/production_drawings_1783495233053.jpg', '/contact/case-study-house/request-a-proposal', 20, FALSE),
('case-study-house', 'locate-map', 'studio hours & location', 'headquarters, address & contact channels', 'for physical visits, interactive map & contact coordinates', ARRAY['Parañaque City', 'Interactive Map', 'Viber & Email'], '/images/contact_headquarters_img_1785470005846.jpg', '/contact/case-study-house/contact-info', 30, FALSE),
('grow-with-us', 'apprenticeship', 'apprenticeship programs', 'for on-the-job training requirements', 'for on-the-job training requirements', ARRAY['Junior Architect', 'Licensure Support', 'Site Experience'], '/images/studio_people_img_1785469993286.jpg', '/contact/grow-with-us/apprenticeship-programs', 10, FALSE),
('grow-with-us', 'studio-regulars', 'regular programs', 'for professionals', 'for professionals', ARRAY['Registered Architect', 'Project Director', 'Design Lead'], '/images/production_drawings_1783495233053.jpg', '/contact/grow-with-us/regular-programs', 20, FALSE),
('partner-with-us', 'suppliers', 'suppliers', 'for material suppliers & trade product specs', 'for material suppliers & trade product specs', ARRAY['Finish Materials', 'Structural Supplies', 'Fixtures'], '/images/kiosk_coffee_bar_1783495252161.jpg', '/contact/partner-with-us/supplier', 10, FALSE),
('partner-with-us', 'consultants', 'consultants', 'for engineering & specialty consultants', 'for engineering & specialty consultants', ARRAY['Structural Engineers', 'MEPFS Designers', 'Environmental'], '/images/contact_headquarters_img_1785470005846.jpg', '/contact/partner-with-us/consultant', 20, FALSE),
('partner-with-us', 'builders', 'builders', 'for trade contractors & specialty builders', 'for trade contractors & specialty builders', ARRAY['General Contractors', 'Millwork Specialists', 'Metal Fabricators'], '/images/studio_process_img_1785469980353.jpg', '/contact/partner-with-us/builder', 30, FALSE),
('process', 'designing-with-values', 'designing with values', 'purpose-driven spatial concepts anchored in environmental & social context', 'designing spaces that respect context, microclimate, and the human experience.', ARRAY['Microclimate', 'Human-Centric', 'Vernacular'], '/images/contact_case_study_house_img_1785469986420.jpg', '/studio/our-process/designing-with-values', 10, FALSE),
('process', 'managing-with-integrity', 'managing with integrity', 'uncompromising fiscal clarity, transparent procurement & rigorous oversight', 'ensuring project success through transparent procurement and uncompromising oversight.', ARRAY['Open-Book Budget', 'Transparent Bids', 'Milestones'], '/images/contact_headquarters_img_1785470005846.jpg', '/studio/our-process/managing-with-integrity', 20, FALSE),
('process', 'building-with-culture', 'building with culture', 'synthesizing regional craftsmanship with modern architectural technology', 'honoring regional craftsmanship by integrating traditional artisan techniques with modern standards.', ARRAY['Artisan Guilds', 'Regional Materials', 'Craftsmanship'], '/images/studio_process_img_1785469980353.jpg', '/studio/our-process/building-with-culture', 30, FALSE),
('studio', 'services', 'services', 'comprehensive & piecework services', 'explore our flexible contract types and architectural scopes', ARRAY['Full Architecture', 'Engineering', 'Modular Detailing'], '/images/studio_services_img_1785469964556.jpg', '/studio/our-services', 10, FALSE),
('studio', 'process', 'process', 'design, manage, build with integrity', 'learn how we design, manage, and build with purpose', ARRAY['Double Diamond', 'Values', 'Culture'], '/images/studio_process_img_1785469980353.jpg', '/studio/our-process', 20, FALSE),
('studio', 'people', 'people', 'our designers, managers & builders', 'meet the multidisciplinary team behind ATBP Collaborative', ARRAY['Designers', 'Managers', 'Builders'], '/images/studio_people_img_1785469993286.jpg', '/studio/our-people', 30, FALSE),
('contact', 'contact-case-study-house', 'case study house', 'private houses, interiors, & bespoke typologies', 'private houses, interiors, & bespoke typologies', ARRAY['Residential', 'Interiors', 'Bespoke'], '/images/contact_case_study_house_img_1785469986420.jpg', '/contact/case-study-house', 10, FALSE),
('contact', 'contact-grow-with-us', 'grow with us', 'internship, apprenticeship & studio regulars', 'internship, apprenticeship & studio regulars', ARRAY['Apprenticeship', 'Careers', 'Regulars'], '/images/contact_careers_img_1785470020165.jpg', '/contact/grow-with-us', 20, FALSE),
('contact', 'contact-partner-with-us', 'partner with us', 'material suppliers, engineering consultants, & builders', 'material suppliers, engineering consultants, & builders', ARRAY['Suppliers', 'Consultants', 'Builders'], '/images/contact_partners_img_1785470031164.jpg', '/contact/partner-with-us', 30, FALSE),
('services', 'comprehensive-services', 'comprehensive design', 'full-lifecycle architectural design, technical engineering, & turnkey delivery', 'Full-envelope design solutions encompassing conceptual planning, structural, MEPFS documents, BIM modeling, and permitting support.', ARRAY['Full Architecture', 'Turnkey Build', 'Masterplanning'], '/images/hero_modern_villa_1783495183350.jpg', '/studio/our-services/comprehensive-services', 10, FALSE),
('services', 'piecework-services', 'piecework services', 'modular technical detailing, targeted consulting & specialized scopes', 'Targeted architectural detailing, modular kitchen/bath designs, single spaces, or individual drawing sets billed per deliverable.', ARRAY['Modular Drafting', 'Permitting Support', 'Facade Detailing'], '/images/kiosk_coffee_bar_1783495252161.jpg', '/studio/our-services/piecework-services', 20, FALSE),
('services', 'consultation-retainer-services', 'consultation & retainer', 'ongoing architectural guidance, strategic advisory & long-term partnerships', 'Continuous, expert architectural advice designed for ongoing developments, portfolio management, or phased projects that require strategic oversight.', ARRAY['Strategic Advisory', 'Portfolio Retainer', 'Technical Audits'], '/images/studio_services_img_1785469964556.jpg', '/studio/our-services/consultation-retainer-services', 30, FALSE)
ON CONFLICT (card_key) DO NOTHING;

-- service_offerings
INSERT INTO public.service_offerings (id, title, section_tag, tagline, description, extra_description, image_url, subtext, pillars, content_columns, sort_order, is_draft) VALUES
('comprehensive-services', 'comprehensive services', 'services | kaya', 'full-lifecycle architectural design, technical engineering, & turnkey delivery', 'End-to-end design and building management from initial site evaluation, conceptual design, regulatory approvals, through technical detailing, construction oversight, and final project handover.', NULL, '/images/hero_modern_villa_1783495183350.jpg', 'From concept to turnkey delivery, we guide every detail of your vision to reality.', '[{"title":"Full Architectural Masterplanning","desc":"Integrated spatial design, exterior form development, and interior zoning tailored to site topology and lifestyle."},{"title":"Engineering & MEPFS Integration","desc":"Comprehensive structural calculation, electrical, plumbing, mechanical, and fire protection coordination."},{"title":"Permitting & Bureaucratic Approvals","desc":"Full regulatory compliance, local government approvals, and environmental clearance documentation."},{"title":"Turnkey Construction Supervision","desc":"On-site quality audits, material inspection, schedule tracking, and seamless contractor direction."}]'::jsonb, '[{"title":"Comprehensive Design Services","paragraphs":["Our design process is rooted in a deep understanding of your vision, lifestyle, and the unique characteristics of your site.","We integrate architectural planning, interior design, and engineering to create cohesive spaces that are both beautiful and functional.","As a design-build studio, we prioritize constructability and material intelligence from the very beginning, ensuring that every design decision aligns with your budget and timeline.","We navigate the complexities of local zoning, building codes, and environmental regulations, streamlining the path to construction."],"linkText":"Learn more about our process in designing","href":"/studio/our-process/designing-with-values"},{"title":"Comprehensive Management Services","paragraphs":["Effective project management is the bridge between a great design and a successful build.","We oversee every phase of the project, from initial cost estimation and value engineering to procurement and scheduling.","Our team acts as your single point of contact, coordinating with specialized consultants, suppliers, and local authorities to keep the project on track.","By maintaining rigorous quality control and transparent communication, we mitigate risks and ensure that the final result exceeds expectations."],"linkText":"Understand how we manage projects","href":"/studio/our-process/managing-with-integrity"},{"title":"Building Construction Services","paragraphs":["Construction is where our designs come to life. We bring decades of hands-on experience and a network of trusted craftsmen to every project.","Our build teams work in tandem with our designers, fostering a collaborative environment that quickly resolves on-site challenges without compromising the design intent.","We employ advanced construction methodologies and sustainable practices to deliver structures of enduring quality and performance.","From groundbreaking to final handover, we are committed to safety, efficiency, and unparalleled craftsmanship in every detail."],"linkText":"Validate our capabilities as Builder","href":"/studio/our-process/building-with-culture"}]'::jsonb, 10, FALSE),

('piecework-services', 'piecework services', 'services | kaya', 'modular technical detailing, targeted consulting & specialized scopes', 'Flexible, specialized engagements designed to resolve critical project bottlenecks, refine complex architectural detailing, or provide expert peer reviews without full turnkey commitments.', NULL, '/images/kiosk_coffee_bar_1783495252161.jpg', 'Targeted architectural solutions and independent technical reviews for bespoke requirements.', '[{"title":"Architectural Working Drawings","desc":"High-precision technical drafting, construction details, and construction-ready drawing packages."},{"title":"Joinery & Facade Detailing","desc":"Bespoke architectural metalwork, millwork, custom fenestration, and enclosure assemblies."},{"title":"Peer Review & Value Engineering","desc":"Independent auditing of third-party blueprints to optimize costs, constructability, and code compliance."},{"title":"Material Specification Audits","desc":"Specialized procurement advisory, finish schedules, and performance material sourcing."}]'::jsonb, '[{"items":[{"title":"Architectural Interiors","content":"Custom interior spatial design focusing on finishes, millwork detailing, ceiling layout, and built-in furniture coordination. We bridge shell design with internal tactility."},{"title":"Lighting Design","content":"Fixture specification, reflected ceiling plans, lux level calculations, and circuit zoning. Crafted to amplify space utility, mood, and material textures."},{"title":"Site Planning","content":"Analyzing solar pathing, typography setbacks, accessibility routing, and easement compliance to optimize building footprint placement on your specific land."}]},{"items":[{"title":"Document & Assessment","content":"Comprehensive auditing of existing blueprints, structural condition reports, spatial efficiency analysis, and code compliance assessments for pre-construction."},{"title":"Code Compliance","content":"Rigorous validation of design plans against building codes, zoning regulations, fire safety policies, and local city ordinances to guarantee permit approvals."},{"title":"Permit Processing","content":"End-to-end administration of governmental approvals, environmental clearances, utility permits, and barangay/city hall certifications."}]},{"items":[{"title":"Masonry","content":"Detailed specifications for stone cladding, brick bonding, retaining wall structures, load-bearing concrete blocks, and external masonry finishes."},{"title":"Paint Jobs","content":"Specification of coating schedules, primer selections, anti-microbial interior paints, weatherproofing exterior paint systems, and custom color swatches."}]}]'::jsonb, 20, FALSE),

('consultation-retainer-services', 'consultation & retainer services', 'services | kaya', 'ongoing architectural guidance, strategic advisory & long-term partnerships', 'Continuous, expert architectural advice designed for ongoing developments, portfolio management, or phased projects that require strategic oversight and flexible, on-demand consultation.', NULL, '/images/studio_services_img_1785469964556.jpg', 'Strategic architectural guidance and design governance for complex, phased projects.', '[{"title":"Strategic Project Advisory","desc":"High-level architectural consulting to evaluate masterplans, spatial viability, and long-term asset value."},{"title":"Feasibility & Zoning Audits","desc":"Preliminary site assessments, land use compliance checks, and regulatory risk analysis before capital commitment."},{"title":"Design Direction Retainers","desc":"Ongoing architectural stewardship for brands and developers requiring continuous design oversight."},{"title":"Independent Technical Auditing","desc":"Objective quality reviews, contractor milestone verification, and material compliance inspections."}]'::jsonb, '[{"title":"Consultation","content":"Flexible, on-demand advisory sessions covering project feasibility, site evaluations, budget estimation, layout advice, and design critiques. Perfect for resolving specific design crossroads without long-term commitments."},{"title":"Retainer","content":"Continuous architectural partner support for phased developments, multi-property portfolios, and long-term asset management. Ensures ongoing design control, contractor alignment, and quality supervision over extended timelines."}]'::jsonb, 30, FALSE)
ON CONFLICT (id) DO NOTHING;

-- service_accordions
INSERT INTO public.service_accordions (id, service_id, column_index, title, content, link_text, link_href, sort_order, is_draft)
VALUES
(
    'a1000000-0000-0000-0000-000000000001',
    'comprehensive-services',
    0,
    'Comprehensive Design Services',
    'Our design process is rooted in a deep understanding of your vision, lifestyle, and the unique characteristics of your site.

We integrate architectural planning, interior design, and engineering to create cohesive spaces that are both beautiful and functional.

As a design-build studio, we prioritize constructability and material intelligence from the very beginning, ensuring that every design decision aligns with your budget and timeline.

We navigate the complexities of local zoning, building codes, and environmental regulations, streamlining the path to construction.',
    'Learn more about our process in designing',
    '/studio/our-process/designing-with-values',
    10,
    FALSE
),
(
    'a1000000-0000-0000-0000-000000000002',
    'comprehensive-services',
    1,
    'Comprehensive Management Services',
    'Effective project management is the bridge between a great design and a successful build.

We oversee every phase of the project, from initial cost estimation and value engineering to procurement and scheduling.

Our team acts as your single point of contact, coordinating with specialized consultants, suppliers, and local authorities to keep the project on track.

By maintaining rigorous quality control and transparent communication, we mitigate risks and ensure that the final result exceeds expectations.',
    'Understand how we manage projects',
    '/studio/our-process/managing-with-integrity',
    20,
    FALSE
),
(
    'a1000000-0000-0000-0000-000000000003',
    'comprehensive-services',
    2,
    'Building Construction Services',
    'Construction is where our designs come to life. We bring decades of hands-on experience and a network of trusted craftsmen to every project.

Our build teams work in tandem with our designers, fostering a collaborative environment that quickly resolves on-site challenges without compromising the design intent.

We employ advanced construction methodologies and sustainable practices to deliver structures of enduring quality and performance.

From groundbreaking to final handover, we are committed to safety, efficiency, and unparalleled craftsmanship in every detail.',
    'Validate our capabilities as Builder',
    '/studio/our-process/building-with-culture',
    30,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000001',
    'piecework-services',
    0,
    'Architectural Interiors',
    'Custom interior spatial design focusing on finishes, millwork detailing, ceiling layout, and built-in furniture coordination. We bridge shell design with internal tactility.',
    NULL,
    NULL,
    10,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000002',
    'piecework-services',
    0,
    'Lighting Design',
    'Fixture specification, reflected ceiling plans, lux level calculations, and circuit zoning. Crafted to amplify space utility, mood, and material textures.',
    NULL,
    NULL,
    20,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000003',
    'piecework-services',
    0,
    'Site Planning',
    'Analyzing solar pathing, typography setbacks, accessibility routing, and easement compliance to optimize building footprint placement on your specific land.',
    NULL,
    NULL,
    30,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000004',
    'piecework-services',
    1,
    'Document & Assessment',
    'Comprehensive auditing of existing blueprints, structural condition reports, spatial efficiency analysis, and code compliance assessments for pre-construction.',
    NULL,
    NULL,
    10,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000005',
    'piecework-services',
    1,
    'Code Compliance',
    'Rigorous validation of design plans against building codes, zoning regulations, fire safety policies, and local city ordinances to guarantee permit approvals.',
    NULL,
    NULL,
    20,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000006',
    'piecework-services',
    1,
    'Permit Processing',
    'End-to-end administration of governmental approvals, environmental clearances, utility permits, and barangay/city hall certifications.',
    NULL,
    NULL,
    30,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000007',
    'piecework-services',
    2,
    'Masonry',
    'Detailed specifications for stone cladding, brick bonding, retaining wall structures, load-bearing concrete blocks, and external masonry finishes.',
    NULL,
    NULL,
    10,
    FALSE
),
(
    'b1000000-0000-0000-0000-000000000008',
    'piecework-services',
    2,
    'Paint Jobs',
    'Specification of coating schedules, primer selections, anti-microbial interior paints, weatherproofing exterior paint systems, and custom color swatches.',
    NULL,
    NULL,
    20,
    FALSE
),
(
    'c1000000-0000-0000-0000-000000000001',
    'consultation-retainer-services',
    0,
    'Consultation',
    'Flexible, on-demand advisory sessions covering project feasibility, site evaluations, budget estimation, layout advice, and design critiques. Perfect for resolving specific design crossroads without long-term commitments.',
    NULL,
    NULL,
    10,
    FALSE
),
(
    'c1000000-0000-0000-0000-000000000002',
    'consultation-retainer-services',
    1,
    'Retainer',
    'Continuous architectural partner support for phased developments, multi-property portfolios, and long-term asset management. Ensures ongoing design control, contractor alignment, and quality supervision over extended timelines.',
    NULL,
    NULL,
    20,
    FALSE
)
ON CONFLICT (id) DO NOTHING;

-- process_philosophies
INSERT INTO public.process_philosophies (id, title, section_tag, tagline, description, extra_description, image_url, subtext, pillars, sort_order, is_draft) VALUES
('designing-with-values', 'designing with values', 'process | paraán', 'purpose-driven spatial concepts anchored in environmental & social context', 'Our design methodology begins with deep contextual listening—ensuring every spatial form respects microclimates, community heritage, resource stewardship, and long-term utility.', 'Every decision we make in the design phase is guided by a commitment to environmental stewardship and human-centric ergonomics. We strive to build enduring structures that act as positive forces within their respective ecologies and communities.', '/images/contact_case_study_house_img_1785469986420.jpg', 'Designing spaces that respect context, microclimate, and the human experience.', '[{"title":"Passive Environmental Response","desc":"Optimizing natural light, cross-ventilation, and solar orientation to minimize operational energy loads."},{"title":"Material Integrity & Circularity","desc":"Prioritizing non-toxic, locally harvested, and enduring building materials that age with grace."},{"title":"Human-Centric Spatial Ergonomics","desc":"Crafting spaces that nurture emotional wellbeing, intuitive navigation, and multi-generational adaptability."},{"title":"Vernacular & Cultural Adaptation","desc":"Harmonizing contemporary spatial minimalism with regional architectural heritage and micro-histories."}]'::jsonb, 10, FALSE),

('managing-with-integrity', 'managing with integrity', 'process | paraán', 'uncompromising fiscal clarity, transparent procurement & rigorous oversight', 'A discipline of project stewardship built on open-book budgeting, transparent contractor bidding, strict schedule milestones, and zero hidden markups.', 'We champion full transparency throughout the lifecycle of every project. By enforcing open-book budgeting and uncompromised quality standards, we protect our clients'' investments and deliver spaces exactly as envisioned, without hidden surprises.', '/images/contact_headquarters_img_1785470005846.jpg', 'Ensuring project success through transparent procurement and uncompromising oversight.', '[{"title":"Open-Book Financial Reporting","desc":"Real-time cost tracking and transparent line-item breakdowns with complete client visibility."},{"title":"Competitive Vendor Bidding","desc":"Unbiased contractor evaluation and transparent bid comparisons to protect project capital."},{"title":"Milestone Verification","desc":"Strict payment releases tied directly to verified site completion and quality benchmarks."},{"title":"Proactive Risk Mitigation","desc":"Pre-emptive issue resolution, delay tracking, and safety compliance protocols."}]'::jsonb, 20, FALSE),

('building-with-culture', 'building with culture', 'process | paraán', 'synthesizing regional craftsmanship with modern architectural technology', 'Bridging time-honored local artisan techniques with modern structural standards to craft buildings deeply rooted in place, character, and tactile permanence.', 'We believe that true sustainability involves preserving cultural heritage and empowering local artisans. By integrating time-honored building techniques with contemporary standards, we create spaces that resonate with history while serving modern needs.', '/images/studio_process_img_1785469980353.jpg', 'Honoring regional craftsmanship by integrating traditional artisan techniques with modern standards.', '[{"title":"Artisan & Guild Collaboration","desc":"Partnering directly with local woodcarvers, stonemasons, weavers, and metal fabricators."},{"title":"Regional Material Sourcing","desc":"Utilizing indigenous timbers, volcanic stone, bamboo composites, and local aggregates."},{"title":"Hybrid Construction Technology","desc":"Pairing modern engineered steel and concrete with hand-crafted natural finishes."},{"title":"Community Skill Empowerment","desc":"Investing in local labor force training and supporting traditional building guilds."}]'::jsonb, 30, FALSE)
ON CONFLICT (id) DO NOTHING;

-- stage_groups
INSERT INTO public.stage_groups (id, process_page_id, name, col_span, sort_order, is_draft) VALUES
-- Designing with Values
('a0000001-0000-0000-0000-000000000001', 'designing-with-values', 'guidance', 4, 10, FALSE),
('a0000001-0000-0000-0000-000000000002', 'designing-with-values', 'experiential', 4, 20, FALSE),
('a0000001-0000-0000-0000-000000000003', 'designing-with-values', 'presence', 4, 30, FALSE),

-- Managing with Integrity
('a0000002-0000-0000-0000-000000000001', 'managing-with-integrity', 'guidance', 4, 10, FALSE),
('a0000002-0000-0000-0000-000000000002', 'managing-with-integrity', 'experiential', 4, 20, FALSE),
('a0000002-0000-0000-0000-000000000003', 'managing-with-integrity', 'presence', 4, 30, FALSE),

-- Building with Culture
('a0000003-0000-0000-0000-000000000001', 'building-with-culture', 'guidance', 4, 10, FALSE),
('a0000003-0000-0000-0000-000000000002', 'building-with-culture', 'experiential', 4, 20, FALSE),
('a0000003-0000-0000-0000-000000000003', 'building-with-culture', 'presence', 4, 30, FALSE)
ON CONFLICT (id) DO NOTHING;

-- process_stages
INSERT INTO public.process_stages (id, process_page_id, stage_group_id, step_number, title, subtitle, description, deliverables, duration, sort_order, is_draft) VALUES
-- Designing with Values
('b0000001-0000-0000-0000-000000000001', 'designing-with-values', 'a0000001-0000-0000-0000-000000000001', '01', 'Discovery Session', 'Initial Consultation & Strategic Alignment', 'An initial casual 2-hour online consultation or in-person session where we align on project scale, site context, vision, and target budget bounds with zero commitment required.', ARRAY['Client Brief & Vision Definition', 'Site & Zoning Feasibility Assessment', 'Budget & Timeline Expectations Alignment', 'Non-Binding Pre-Design Roadmap'], '1 - 2 Weeks', 10, FALSE),
('b0000001-0000-0000-0000-000000000002', 'designing-with-values', 'a0000001-0000-0000-0000-000000000001', '02', 'Proposal Review', 'Tailored Scope of Services & Commercial Alignment', 'We submit a comprehensive, transparent design-build proposal outlining project scope, deliverables, team structure, and milestone payment schedules for client alignment.', ARRAY['Detailed Scope of Architectural Services', 'Phase-by-Phase Deliverables Checklist', 'Transparent Fee Structure & Payment Terms', 'Project Master Schedule'], '1 - 2 Weeks', 20, FALSE),
('b0000001-0000-0000-0000-000000000003', 'designing-with-values', 'a0000001-0000-0000-0000-000000000001', '03', 'Contract Review', 'Formalizing Service Agreements & Governance', 'We draft and finalize notarized service agreements mapping out precise legal responsibilities, project milestones, quality guarantees, and progressive payment stages.', ARRAY['Notarized Architectural Service Agreement', 'Defined Progressive Payment Schedule', 'Legal & Regulatory Compliance Framework', 'Milestone Verification Protocols'], '1 Week', 30, FALSE),
('b0000001-0000-0000-0000-000000000004', 'designing-with-values', 'a0000001-0000-0000-0000-000000000002', '04', 'Design Stage', 'Spatial Programming & Conceptual Massing', 'Guided by the Double Diamond design framework, we analyze site orientation, solar diagnostics, and spatial requirements to synthesize schematic floor layouts and 3D architectural massing.', ARRAY['Solar & Environmental Diagnostics', 'Spatial Programming Matrix', 'Schematic Architectural Floor Plans', '3D Volumetric Concept Models'], '4 - 8 Weeks', 40, FALSE),
('b0000001-0000-0000-0000-000000000005', 'designing-with-values', 'a0000001-0000-0000-0000-000000000002', '05', 'Technical Stage', 'BIM Engineering & Permit-Ready Blueprints', 'We refine conceptual designs into high-resolution technical BIM models, integrating structural engineering, MEPFS systems, finish schedules, and construction drawing packages.', ARRAY['High-Resolution Technical BIM Models', 'Integrated Structural & MEPFS Systems', 'Permit-Ready Construction Drawings', 'Material Specifications & Schedules'], '6 - 10 Weeks', 50, FALSE),
('b0000001-0000-0000-0000-000000000006', 'designing-with-values', 'a0000001-0000-0000-0000-000000000002', '06', 'Construction Stage', 'On-Site Execution & Quality Supervision', 'From contractor bidding and procurement to continuous on-site architectural oversight and quality assurance inspections, we safeguard the design intent through turnkey completion.', ARRAY['Contractor Bidding & Procurement Support', 'Continuous On-Site Quality Inspections', 'Material Compliance & Verification', 'Turnkey Handover & Final Sign-Off'], '6 - 18 Months', 60, FALSE),
('b0000001-0000-0000-0000-000000000007', 'designing-with-values', 'a0000001-0000-0000-0000-000000000003', '07', '15-Year Project Support', 'Long-Term Stewardship & Warranty Care', 'Our engagement continues far past move-in day. We provide a 15-year structural and maintenance support protocol to guarantee enduring building performance and client peace of mind.', ARRAY['15-Year Structural Integrity Guarantee', 'Scheduled Post-Occupancy Audits', 'Building Maintenance & Renovation Advice', 'Dedicated Lifetime Client Support Line'], '15 Years', 70, FALSE),

-- Managing with Integrity
('b0000002-0000-0000-0000-000000000001', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000001', '01', 'Discovery Session', 'Initial Consultation & Strategic Alignment', 'An initial casual 2-hour online consultation or in-person session where we align on project scale, site context, vision, and target budget bounds with zero commitment required.', ARRAY['Client Brief & Vision Definition', 'Site & Zoning Feasibility Assessment', 'Budget & Timeline Expectations Alignment', 'Non-Binding Pre-Design Roadmap'], '1 - 2 Weeks', 10, FALSE),
('b0000002-0000-0000-0000-000000000002', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000001', '02', 'Proposal Review', 'Tailored Scope of Services & Commercial Alignment', 'We submit a comprehensive, transparent design-build proposal outlining project scope, deliverables, team structure, and milestone payment schedules for client alignment.', ARRAY['Detailed Scope of Architectural Services', 'Phase-by-Phase Deliverables Checklist', 'Transparent Fee Structure & Payment Terms', 'Project Master Schedule'], '1 - 2 Weeks', 20, FALSE),
('b0000002-0000-0000-0000-000000000003', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000001', '03', 'Contract Review', 'Formalizing Service Agreements & Governance', 'We draft and finalize notarized service agreements mapping out precise legal responsibilities, project milestones, quality guarantees, and progressive payment stages.', ARRAY['Notarized Architectural Service Agreement', 'Defined Progressive Payment Schedule', 'Legal & Regulatory Compliance Framework', 'Milestone Verification Protocols'], '1 Week', 30, FALSE),
('b0000002-0000-0000-0000-000000000004', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000002', '04', 'Design Stage', 'Spatial Programming & Conceptual Massing', 'Guided by the Double Diamond design framework, we analyze site orientation, solar diagnostics, and spatial requirements to synthesize schematic floor layouts and 3D architectural massing.', ARRAY['Solar & Environmental Diagnostics', 'Spatial Programming Matrix', 'Schematic Architectural Floor Plans', '3D Volumetric Concept Models'], '4 - 8 Weeks', 40, FALSE),
('b0000002-0000-0000-0000-000000000005', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000002', '05', 'Technical Stage', 'BIM Engineering & Permit-Ready Blueprints', 'We refine conceptual designs into high-resolution technical BIM models, integrating structural engineering, MEPFS systems, finish schedules, and construction drawing packages.', ARRAY['High-Resolution Technical BIM Models', 'Integrated Structural & MEPFS Systems', 'Permit-Ready Construction Drawings', 'Material Specifications & Schedules'], '6 - 10 Weeks', 50, FALSE),
('b0000002-0000-0000-0000-000000000006', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000002', '06', 'Construction Stage', 'On-Site Execution & Quality Supervision', 'From contractor bidding and procurement to continuous on-site architectural oversight and quality assurance inspections, we safeguard the design intent through turnkey completion.', ARRAY['Contractor Bidding & Procurement Support', 'Continuous On-Site Quality Inspections', 'Material Compliance & Verification', 'Turnkey Handover & Final Sign-Off'], '6 - 18 Months', 60, FALSE),
('b0000002-0000-0000-0000-000000000007', 'managing-with-integrity', 'a0000002-0000-0000-0000-000000000003', '07', '15-Year Project Support', 'Long-Term Stewardship & Warranty Care', 'Our engagement continues far past move-in day. We provide a 15-year structural and maintenance support protocol to guarantee enduring building performance and client peace of mind.', ARRAY['15-Year Structural Integrity Guarantee', 'Scheduled Post-Occupancy Audits', 'Building Maintenance & Renovation Advice', 'Dedicated Lifetime Client Support Line'], '15 Years', 70, FALSE),

-- Building with Culture
('b0000003-0000-0000-0000-000000000001', 'building-with-culture', 'a0000003-0000-0000-0000-000000000001', '01', 'Discovery Session', 'Initial Consultation & Strategic Alignment', 'An initial casual 2-hour online consultation or in-person session where we align on project scale, site context, vision, and target budget bounds with zero commitment required.', ARRAY['Client Brief & Vision Definition', 'Site & Zoning Feasibility Assessment', 'Budget & Timeline Expectations Alignment', 'Non-Binding Pre-Design Roadmap'], '1 - 2 Weeks', 10, FALSE),
('b0000003-0000-0000-0000-000000000002', 'building-with-culture', 'a0000003-0000-0000-0000-000000000001', '02', 'Proposal Review', 'Tailored Scope of Services & Commercial Alignment', 'We submit a comprehensive, transparent design-build proposal outlining project scope, deliverables, team structure, and milestone payment schedules for client alignment.', ARRAY['Detailed Scope of Architectural Services', 'Phase-by-Phase Deliverables Checklist', 'Transparent Fee Structure & Payment Terms', 'Project Master Schedule'], '1 - 2 Weeks', 20, FALSE),
('b0000003-0000-0000-0000-000000000003', 'building-with-culture', 'a0000003-0000-0000-0000-000000000001', '03', 'Contract Review', 'Formalizing Service Agreements & Governance', 'We draft and finalize notarized service agreements mapping out precise legal responsibilities, project milestones, quality guarantees, and progressive payment stages.', ARRAY['Notarized Architectural Service Agreement', 'Defined Progressive Payment Schedule', 'Legal & Regulatory Compliance Framework', 'Milestone Verification Protocols'], '1 Week', 30, FALSE),
('b0000003-0000-0000-0000-000000000004', 'building-with-culture', 'a0000003-0000-0000-0000-000000000002', '04', 'Design Stage', 'Spatial Programming & Conceptual Massing', 'Guided by the Double Diamond design framework, we analyze site orientation, solar diagnostics, and spatial requirements to synthesize schematic floor layouts and 3D architectural massing.', ARRAY['Solar & Environmental Diagnostics', 'Spatial Programming Matrix', 'Schematic Architectural Floor Plans', '3D Volumetric Concept Models'], '4 - 8 Weeks', 40, FALSE),
('b0000003-0000-0000-0000-000000000005', 'building-with-culture', 'a0000003-0000-0000-0000-000000000002', '05', 'Technical Stage', 'BIM Engineering & Permit-Ready Blueprints', 'We refine conceptual designs into high-resolution technical BIM models, integrating structural engineering, MEPFS systems, finish schedules, and construction drawing packages.', ARRAY['High-Resolution Technical BIM Models', 'Integrated Structural & MEPFS Systems', 'Permit-Ready Construction Drawings', 'Material Specifications & Schedules'], '6 - 10 Weeks', 50, FALSE),
('b0000003-0000-0000-0000-000000000006', 'building-with-culture', 'a0000003-0000-0000-0000-000000000002', '06', 'Construction Stage', 'On-Site Execution & Quality Supervision', 'From contractor bidding and procurement to continuous on-site architectural oversight and quality assurance inspections, we safeguard the design intent through turnkey completion.', ARRAY['Contractor Bidding & Procurement Support', 'Continuous On-Site Quality Inspections', 'Material Compliance & Verification', 'Turnkey Handover & Final Sign-Off'], '6 - 18 Months', 60, FALSE),
('b0000003-0000-0000-0000-000000000007', 'building-with-culture', 'a0000003-0000-0000-0000-000000000003', '07', '15-Year Project Support', 'Long-Term Stewardship & Warranty Care', 'Our engagement continues far past move-in day. We provide a 15-year structural and maintenance support protocol to guarantee enduring building performance and client peace of mind.', ARRAY['15-Year Structural Integrity Guarantee', 'Scheduled Post-Occupancy Audits', 'Building Maintenance & Renovation Advice', 'Dedicated Lifetime Client Support Line'], '15 Years', 70, FALSE)
ON CONFLICT (id) DO NOTHING;
-- END WEBSITE CONTENT SEED
-- END BASELINE SEED

-- The reset must finish with only the requested founder profile and no projects.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.projects)
    OR (SELECT count(*) FROM public.people) <> 1
    OR NOT EXISTS (SELECT 1 FROM public.people WHERE id = 'marchie-borja'
      AND profile_photo_url = '/images/avatars/avatar-portrait-fallback.svg') THEN
    RAISE EXCEPTION 'Baseline restoration incomplete; rolling back';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;

SELECT 'roles' AS retained_table, count(*) AS row_count FROM public.roles
UNION ALL SELECT 'tracks', count(*) FROM public.tracks
UNION ALL SELECT 'project_categories', count(*) FROM public.project_categories
UNION ALL SELECT 'project_typologies', count(*) FROM public.project_typologies
UNION ALL SELECT 'contract_types', count(*) FROM public.contract_types
UNION ALL SELECT 'marchie-borja (expected 1)', count(*) FROM public.people WHERE id = 'marchie-borja'

UNION ALL SELECT 'site_pages', count(*) FROM public.site_pages
UNION ALL SELECT 'navigation_cards', count(*) FROM public.navigation_cards
UNION ALL SELECT 'service_offerings', count(*) FROM public.service_offerings
UNION ALL SELECT 'service_accordions', count(*) FROM public.service_accordions
UNION ALL SELECT 'process_philosophies', count(*) FROM public.process_philosophies
UNION ALL SELECT 'stage_groups', count(*) FROM public.stage_groups
UNION ALL SELECT 'process_stages', count(*) FROM public.process_stages
UNION ALL SELECT 'Marchie credentials (expected 3 on a fresh reset)', count(*) FROM public.person_credentials WHERE person_id = 'marchie-borja'
UNION ALL SELECT 'projects (expected 0)', count(*) FROM public.projects
UNION ALL SELECT 'people (expected 1)', count(*) FROM public.people
UNION ALL SELECT 'admin_users (expected 0)', count(*) FROM public.admin_users
UNION ALL SELECT 'auth.users (expected 0)', count(*) FROM auth.users;
