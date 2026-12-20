-- Restore required project options after a roles-only reset.
-- Run this entire file manually in the intended Supabase project's SQL Editor.
-- Adds missing reference rows only. Preserves existing rows and content.
-- No demo projects, people, accounts, or uploaded image URLs are inserted.
BEGIN;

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

COMMIT;

-- On an empty database: 3 categories, 9 typologies, 5 contract types.
SELECT 'project_categories' AS reference_table, count(*) AS row_count FROM public.project_categories
UNION ALL SELECT 'project_typologies', count(*) FROM public.project_typologies
UNION ALL SELECT 'contract_types', count(*) FROM public.contract_types;
