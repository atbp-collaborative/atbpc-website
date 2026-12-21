import { expect, test, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getProjectReferenceData, projectReferenceError, type ProjectReferenceData } from '@/services/supabase/project-reference.service';

const references: ProjectReferenceData = {
  categories: [{ id: 'Shelter', name: 'Shelter', tagline: 'for the way you live' }],
  typologies: [{ id: 'tiny-living', categoryId: 'Shelter', name: 'Tiny Living' }],
  contractTypes: [{ id: 'comprehensive-design', code: 'DESIGN', name: 'Design', serviceTier: 'comprehensive', contractModel: 'Design-Build' }],
};

test('an empty database returns setup guidance instead of allowing a foreign key failure', () => {
  expect(projectReferenceError({ categories: [], typologies: [], contractTypes: [] }, 'Shelter', 'tiny-living', 'comprehensive-design')).toContain('not been configured');
});

test('valid references are accepted, including an optional absent contract', () => {
  expect(projectReferenceError(references, 'Shelter', 'tiny-living', 'comprehensive-design')).toBeNull();
  expect(projectReferenceError(references, 'Shelter', 'tiny-living', null)).toBeNull();
});

test('deleted selections and typologies from another category are rejected', () => {
  expect(projectReferenceError(references, 'Community', 'tiny-living')).toContain('category is unavailable');
  expect(projectReferenceError(references, 'Shelter', 'removed')).toContain('typology');
  expect(projectReferenceError({ ...references, typologies: [{ id: 'tiny-living', categoryId: 'Community', name: 'Tiny Living' }] }, 'Shelter', 'tiny-living')).toContain('typology');
  expect(projectReferenceError(references, 'Shelter', 'tiny-living', 'removed')).toContain('contract type is unavailable');
});

test('database IDs are validated without replacing custom IDs with hardcoded defaults', () => {
  expect(projectReferenceError({
    categories: [{ id: 'custom', name: 'Custom', tagline: '' }],
    typologies: [{ id: 'custom-typology', categoryId: 'custom', name: 'Custom typology' }],
    contractTypes: [],
  }, 'custom', 'custom-typology')).toBeNull();
});

function mockClient(rows: Record<string, unknown[]>, failedTable?: string) {
  return { from: vi.fn((table: string) => ({ select: () => ({ order: async () => ({
    data: rows[table] || [], error: table === failedTable ? { message: 'read failed' } : null,
  }) }) })) } as unknown as SupabaseClient;
}

test('reference reads return empty lists without mock fallback data', async () => {
  expect(await getProjectReferenceData(mockClient({}))).toEqual({ categories: [], typologies: [], contractTypes: [] });
});

test('database fields are mapped for category, cascading typology, and contract controls', async () => {
  const result = await getProjectReferenceData(mockClient({
    project_categories: [{ id: 'Shelter', name: 'Shelter', tagline: 'Live', hero_image_url: 'image.jpg', sort_order: 1 }],
    project_typologies: [{ id: 'tiny-living', category_id: 'Shelter', name: 'Tiny Living', sort_order: 10 }],
    contract_types: [{ id: 'design', code: 'DESIGN', name: 'Design', service_tier: 'comprehensive', contract_model: 'Design-Build', sort_order: 10 }],
  }));
  expect(result.categories[0]).toMatchObject({ id: 'Shelter', heroImageUrl: 'image.jpg', sortOrder: 1 });
  expect(result.typologies[0]).toMatchObject({ id: 'tiny-living', categoryId: 'Shelter' });
  expect(result.contractTypes[0]).toMatchObject({ id: 'design', serviceTier: 'comprehensive', contractModel: 'Design-Build' });
});

test('reference query errors are surfaced rather than treated as an empty successful read', async () => {
  await expect(getProjectReferenceData(mockClient({}, 'project_typologies'))).rejects.toThrow('Unable to load project options');
});
