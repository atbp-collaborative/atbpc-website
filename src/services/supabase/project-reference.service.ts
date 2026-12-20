import type { SupabaseClient } from '@supabase/supabase-js';
import { supabasePublic } from '@/lib/supabase/public';
import type { ProjectCategoryItem, ProjectTypologyItem, ContractTypeItem } from '@/types';

export interface ProjectReferenceData {
  categories: ProjectCategoryItem[];
  typologies: ProjectTypologyItem[];
  contractTypes: ContractTypeItem[];
}

export async function getProjectReferenceData(
  client: SupabaseClient = supabasePublic,
): Promise<ProjectReferenceData> {
  const [categories, typologies, contracts] = await Promise.all([
    client.from('project_categories').select('*').order('sort_order'),
    client.from('project_typologies').select('*').order('sort_order'),
    client.from('contract_types').select('*').order('sort_order'),
  ]);
  for (const result of [categories, typologies, contracts]) {
    if (result.error) throw new Error('Unable to load project options. Please try again.');
  }
  return {
    categories: (categories.data || []).map((row) => ({
      id: row.id, name: row.name, tagline: row.tagline,
      heroImageUrl: row.hero_image_url || undefined, sortOrder: row.sort_order,
    })),
    typologies: (typologies.data || []).map((row) => ({
      id: row.id, categoryId: row.category_id, name: row.name,
      description: row.description || undefined, sortOrder: row.sort_order,
    })),
    contractTypes: (contracts.data || []).map((row) => ({
      id: row.id, code: row.code, name: row.name, serviceTier: row.service_tier,
      contractModel: row.contract_model, description: row.description || undefined,
      sortOrder: row.sort_order,
    })),
  };
}

export function projectReferenceError(
  references: ProjectReferenceData,
  categoryId: string,
  typologyId: string,
  contractTypeId?: string | null,
): string | null {
  if (!references.categories.length || !references.typologies.length) {
    return 'Project categories and typologies have not been configured. Ask a superadmin to restore the project reference data, then reload this page.';
  }
  if (!references.categories.some((row) => row.id === categoryId)) {
    return 'The selected project category is unavailable. Reload this page and select a category again.';
  }
  if (!references.typologies.some((row) => row.id === typologyId && row.categoryId === categoryId)) {
    return 'Select an available typology belonging to the selected project category.';
  }
  if (contractTypeId && !references.contractTypes.some((row) => row.id === contractTypeId)) {
    return 'The selected contract type is unavailable. Reload this page and select a contract type again.';
  }
  return null;
}
